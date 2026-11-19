// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// SEO analysis result shape. Part of the SEO engine (the stored record
// type was dropped; this is the pure analysis output the engine returns).
import type { PerformanceResult } from "./performance";

export interface SeoAnalysisResult {
  url: string;
  fetchedAt: string;
  responseTimeMs: number;

  overallScore: number;
  scores: {
    onPage: number;
    technical: number;
    content: number;
    images: number;
    mobile: number;
    pagespeed: number;
  };

  title: { text: string | null; charCount: number; wordCount: number; status: TitleStatus };
  metaDescription: { text: string | null; charCount: number; wordCount: number; status: TitleStatus };
  links: { internal: number; external: number; nofollow: number; missingTitle: number; missingText: number; total: number };
  wordCount: number;

  fleschScore: number;
  fleschLabel: string;
  keywordDensity: KeywordEntry[];

  headings: HeadingNode[];

  images: { total: number; missingAlt: number; missingTitle: number };

  codeTextRatio: { htmlBytes: number; textBytes: number; ratio: number; elementCount: number };

  technical: { gzip: boolean; http2: boolean; hasSitemap: boolean; responseTimeMs: number };

  mobile: { hasViewportMeta: boolean; viewportContent: string | null };

  pagespeed: { desktop: PageSpeedMetrics | null; mobile: PageSpeedMetrics | null };

  /** Whether Lighthouse (Google PageSpeed API) ran; false = we used the keyless measurement below. */
  pagespeedRan: boolean;

  /** Keyless performance measurement (always present): real page weight, requests, etc. */
  performance: PerformanceResult | null;

  serp: { title: string | null; description: string | null; url: string };
}

export type TitleStatus = "ok" | "too_short" | "too_long" | "missing";

export interface KeywordEntry {
  keyword: string;
  count: number;
  inTitle: boolean;
  inH1: boolean;
  inH2: boolean;
  inMeta: boolean;
  density: number;
}

export interface HeadingNode {
  level: 1 | 2 | 3 | 4;
  text: string;
}

export interface PageSpeedMetrics {
  score: number;
  fcp: number;
  speedIndex: number;
  tti: number;
  lcp: number;
  tbt: number;
  cls: number;
  /** Base64 data URL of the final screenshot captured by Lighthouse (data:image/jpeg;base64,...). */
  screenshot?: string;
}
