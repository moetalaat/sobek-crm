// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Keyless performance measurement: no Google API, no headless Chrome. We fetch
// the page's assets (bounded + concurrency-limited) and measure real page
// weight, request count, render-blocking resources, TTFB, compression, and
// caching, then derive a 0-100 speed score. Honest, concrete numbers for the
// report without the cost of running Lighthouse on the server. If PAGESPEED_API_KEY
// is set, the engine uses real Lighthouse scores instead (this stays as the
// always-available baseline).
import type { HTMLElement } from "node-html-parser";
import { proxiedFetch } from "@/lib/net";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const MAX_ASSETS = 30;
// Through the scraping proxy (50 connections per port, shared with the browser worker): keep it to a few at once.
const CONCURRENCY = 4;
const ASSET_TIMEOUT_MS = 5000;

export interface PerformanceResult {
  measured: boolean;
  pageWeightKb: number;
  requestCount: number;
  renderBlocking: number;
  ttfbMs: number;
  compressed: boolean;
  cached: boolean;
  score: number;
  biggest: { url: string; kb: number }[];
}

function absUrl(base: string, href: string): string | null {
  try {
    const u = new URL(href, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

async function assetSize(url: string): Promise<number> {
  try {
    const res = await proxiedFetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(ASSET_TIMEOUT_MS),
      headers: { "user-agent": UA },
    });
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      return 0;
    }
    const cl = res.headers.get("content-length");
    if (cl) {
      res.body?.cancel().catch(() => {});
      return parseInt(cl, 10) || 0;
    }
    const buf = await res.arrayBuffer();
    return buf.byteLength;
  } catch {
    return 0;
  }
}

async function sizeAll(urls: string[]): Promise<number[]> {
  const out = new Array<number>(urls.length).fill(0);
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const idx = i++;
      out[idx] = await assetSize(urls[idx]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  return out;
}

export async function measurePerformance(
  pageUrl: string,
  root: HTMLElement,
  htmlBytes: number,
  ttfbMs: number,
  headers: Headers,
): Promise<PerformanceResult> {
  // Collect asset URLs (scripts, stylesheets, images).
  const urls = new Set<string>();
  for (const s of root.querySelectorAll("script[src]")) {
    const u = absUrl(pageUrl, s.getAttribute("src") || "");
    if (u) urls.add(u);
  }
  for (const l of root.querySelectorAll('link[rel="stylesheet"]')) {
    const u = absUrl(pageUrl, l.getAttribute("href") || "");
    if (u) urls.add(u);
  }
  for (const img of root.querySelectorAll("img[src]")) {
    const u = absUrl(pageUrl, img.getAttribute("src") || "");
    if (u) urls.add(u);
  }
  const list = [...urls].slice(0, MAX_ASSETS);
  const sizes = await sizeAll(list);

  const assetBytes = sizes.reduce((a, b) => a + b, 0);
  const totalBytes = htmlBytes + assetBytes;
  const biggest = list
    .map((url, i) => ({ url, kb: Math.round((sizes[i] || 0) / 1024) }))
    .sort((a, b) => b.kb - a.kb)
    .slice(0, 3)
    .filter((x) => x.kb > 0);

  // Render-blocking: head scripts without async/defer + head stylesheets.
  let renderBlocking = 0;
  const head = root.querySelector("head");
  if (head) {
    for (const s of head.querySelectorAll("script[src]")) {
      if (!s.hasAttribute("async") && !s.hasAttribute("defer")) renderBlocking++;
    }
    renderBlocking += head.querySelectorAll('link[rel="stylesheet"]').length;
  }

  const enc = headers.get("content-encoding") || "";
  const compressed = enc.includes("gzip") || enc.includes("br") || enc.includes("deflate");
  const cacheControl = headers.get("cache-control") || "";
  const cached = (cacheControl !== "" && !/no-store|no-cache/.test(cacheControl)) || headers.has("expires");

  const requestCount = 1 + list.length;
  const mb = totalBytes / 1048576;

  let score = 100;
  if (mb > 4) score -= 35;
  else if (mb > 2) score -= 20;
  else if (mb > 1) score -= 8;
  if (requestCount > 100) score -= 20;
  else if (requestCount > 50) score -= 10;
  if (renderBlocking > 6) score -= 20;
  else if (renderBlocking > 3) score -= 10;
  if (ttfbMs > 1000) score -= 20;
  else if (ttfbMs > 500) score -= 10;
  if (!compressed) score -= 10;
  if (!cached) score -= 5;
  score = Math.max(0, Math.min(100, score));

  return {
    measured: true,
    pageWeightKb: Math.round(totalBytes / 1024),
    requestCount,
    renderBlocking,
    ttfbMs,
    compressed,
    cached,
    score,
    biggest,
  };
}
