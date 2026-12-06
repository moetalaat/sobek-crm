// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// The SEO analysis engine. Runs in-process, no job queue.
// Pure: takes a URL, returns a structured SeoAnalysisResult. PageSpeed runs only
// when PAGESPEED_API_KEY is set (otherwise its scores are null and the weighting
// renormalizes around it).
import { parse, type HTMLElement } from "node-html-parser";
import { computeFlesch, fleschLabel } from "./flesch";
import { extractKeywords } from "./keywords";
import { computeScores } from "./scorer";
import { measurePerformance } from "./performance";
import { proxiedFetch } from "@/lib/net";
import type { SeoAnalysisResult, HeadingNode, PageSpeedMetrics, TitleStatus } from "./types";

export async function analyzeSeo(rawUrl: string): Promise<SeoAnalysisResult> {
  const url = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;

  // 1. Fetch the page
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const startTime = Date.now();
  const response = await proxiedFetch(url, {
    signal: controller.signal,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  clearTimeout(timeout);
  const responseTimeMs = Date.now() - startTime;
  const finalUrl = response.url || url;
  const html = await response.text();

  // 2. Parse + analyze
  const root = parse(html);
  const titleData = extractTitle(root);
  const metaData = extractMeta(root);
  const linkData = extractLinks(root, finalUrl);
  const headings = extractHeadings(root);
  const imageData = extractImages(root);
  const bodyText = extractBodyText(root);
  const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
  const codeTextRatio = computeCodeTextRatio(html, root, bodyText);
  const mobileData = extractMobile(root);
  const technicalData = extractTechnical(response, responseTimeMs);

  const fleschScore = computeFlesch(bodyText);
  const fleschLbl = fleschLabel(fleschScore);

  const h1Texts = headings.filter((h) => h.level === 1).map((h) => h.text);
  const h2Texts = headings.filter((h) => h.level === 2).map((h) => h.text);
  const keywordDensity = extractKeywords(bodyText, titleData.text || "", h1Texts, h2Texts, metaData.text || "");

  technicalData.hasSitemap = await checkSitemap(finalUrl);

  // Keyless performance measurement (always runs): real page weight, requests, etc.
  let performance = null;
  try {
    performance = await measurePerformance(finalUrl, root, codeTextRatio.htmlBytes, responseTimeMs, response.headers);
  } catch {
    // non-blocking
  }

  // Lighthouse via Google PageSpeed API (only if a key is configured).
  let pagespeedDesktop: PageSpeedMetrics | null = null;
  let pagespeedMobile: PageSpeedMetrics | null = null;
  try {
    const [desktop, mobile] = await Promise.all([callPageSpeed(finalUrl, "desktop"), callPageSpeed(finalUrl, "mobile")]);
    pagespeedDesktop = desktop;
    pagespeedMobile = mobile;
  } catch {
    // non-blocking
  }
  const pagespeedRan = pagespeedDesktop !== null || pagespeedMobile !== null;

  const partial = {
    url: finalUrl,
    fetchedAt: new Date().toISOString(),
    responseTimeMs,
    title: titleData,
    metaDescription: metaData,
    links: linkData,
    wordCount,
    fleschScore,
    fleschLabel: fleschLbl,
    keywordDensity,
    headings,
    images: imageData,
    codeTextRatio,
    technical: technicalData,
    mobile: mobileData,
    pagespeed: { desktop: pagespeedDesktop, mobile: pagespeedMobile },
    pagespeedRan,
    performance,
    serp: { title: titleData.text, description: metaData.text, url: finalUrl },
  };

  const { overallScore, scores } = computeScores(partial);
  return { ...partial, overallScore, scores };
}

// --- Extraction modules (ported unchanged) ---

function extractTitle(root: HTMLElement) {
  const el = root.querySelector("title");
  const text = el?.textContent?.trim() || null;
  const charCount = text?.length ?? 0;
  const wordCount = text ? text.split(/\s+/).length : 0;
  let status: TitleStatus = "missing";
  if (text) status = charCount < 30 ? "too_short" : charCount > 70 ? "too_long" : "ok";
  return { text, charCount, wordCount, status };
}

function extractMeta(root: HTMLElement) {
  const el = root.querySelector('meta[name="description"]');
  const text = el?.getAttribute("content")?.trim() || null;
  const charCount = text?.length ?? 0;
  const wordCount = text ? text.split(/\s+/).length : 0;
  let status: TitleStatus = "missing";
  if (text) status = charCount < 70 ? "too_short" : charCount > 160 ? "too_long" : "ok";
  return { text, charCount, wordCount, status };
}

function extractLinks(root: HTMLElement, pageUrl: string) {
  const anchors = root.querySelectorAll("a");
  let internal = 0;
  let external = 0;
  let nofollow = 0;
  let missingTitle = 0;
  let missingText = 0;
  let origin: string;
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    origin = "";
  }
  for (const a of anchors) {
    const href = a.getAttribute("href") || "";
    const rel = a.getAttribute("rel") || "";
    if (href.startsWith("/") || href.startsWith("#") || (origin && href.startsWith(origin))) internal++;
    else if (href.startsWith("http")) external++;
    if (rel.includes("nofollow")) nofollow++;
    if (!a.getAttribute("title")) missingTitle++;
    if (!a.textContent?.trim() && !a.querySelector("img")) missingText++;
  }
  return { internal, external, nofollow, missingTitle, missingText, total: anchors.length };
}

function extractHeadings(root: HTMLElement): HeadingNode[] {
  const headings: HeadingNode[] = [];
  for (const el of root.querySelectorAll("h1, h2, h3, h4")) {
    const tag = el.tagName?.toLowerCase();
    const level = parseInt(tag?.replace("h", "") || "0", 10) as 1 | 2 | 3 | 4;
    if (level >= 1 && level <= 4) headings.push({ level, text: el.textContent?.trim() || "(No Text)" });
  }
  return headings;
}

function extractImages(root: HTMLElement) {
  const imgs = root.querySelectorAll("img");
  let missingAlt = 0;
  let missingTitle = 0;
  for (const img of imgs) {
    if (!img.getAttribute("alt")) missingAlt++;
    if (!img.getAttribute("title")) missingTitle++;
  }
  return { total: imgs.length, missingAlt, missingTitle };
}

function extractBodyText(root: HTMLElement): string {
  const body = root.querySelector("body");
  if (!body) return root.textContent || "";
  const clone = parse(body.outerHTML);
  for (const el of clone.querySelectorAll("script, style, noscript")) el.remove();
  return clone.textContent?.replace(/\s+/g, " ").trim() || "";
}

function computeCodeTextRatio(html: string, root: HTMLElement, bodyText: string) {
  const htmlBytes = new TextEncoder().encode(html).length;
  const textBytes = new TextEncoder().encode(bodyText).length;
  const elementCount = root.querySelectorAll("*").length;
  return {
    htmlBytes,
    textBytes,
    ratio: htmlBytes > 0 ? Math.round((textBytes / htmlBytes) * 10000) / 100 : 0,
    elementCount,
  };
}

function extractMobile(root: HTMLElement) {
  const viewport = root.querySelector('meta[name="viewport"]');
  return { hasViewportMeta: !!viewport, viewportContent: viewport?.getAttribute("content") || null };
}

function extractTechnical(response: Response, responseTimeMs: number) {
  const encoding = response.headers.get("content-encoding") || "";
  const gzip = encoding.includes("gzip") || encoding.includes("br");
  const altSvc = response.headers.get("alt-svc") || "";
  const http2 = altSvc.includes("h2") || altSvc.includes("h3");
  return { gzip, http2, hasSitemap: false, responseTimeMs };
}

async function checkSitemap(pageUrl: string): Promise<boolean> {
  try {
    const origin = new URL(pageUrl).origin;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await proxiedFetch(`${origin}/sitemap.xml`, { method: "HEAD", signal: controller.signal, redirect: "follow" });
    clearTimeout(timeout);
    return res.ok;
  } catch {
    return false;
  }
}

async function callPageSpeed(url: string, strategy: "desktop" | "mobile"): Promise<PageSpeedMetrics | null> {
  const apiKey = process.env.PAGESPEED_API_KEY;
  if (!apiKey) return null;
  const params = new URLSearchParams({ url, strategy, key: apiKey, category: "performance" });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
    signal: controller.signal,
  });
  clearTimeout(timeout);
  if (!res.ok) return null;
  const json = (await res.json()) as {
    lighthouseResult?: {
      categories?: { performance?: { score?: number } };
      audits?: Record<string, { numericValue?: number; details?: { data?: string } }>;
    };
  };
  const lighthouse = json.lighthouseResult;
  if (!lighthouse) return null;
  const perfScore = Math.round((lighthouse.categories?.performance?.score ?? 0) * 100);
  const audits = lighthouse.audits || {};
  return {
    score: perfScore,
    fcp: audits["first-contentful-paint"]?.numericValue ?? 0,
    speedIndex: audits["speed-index"]?.numericValue ?? 0,
    tti: audits["interactive"]?.numericValue ?? 0,
    lcp: audits["largest-contentful-paint"]?.numericValue ?? 0,
    tbt: audits["total-blocking-time"]?.numericValue ?? 0,
    cls: audits["cumulative-layout-shift"]?.numericValue ?? 0,
    screenshot: audits["final-screenshot"]?.details?.data,
  };
}
