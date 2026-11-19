// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Score computation. Part of the SEO engine. When
// PageSpeed did not run (no API key), its weight is dropped and the remaining
// weights renormalize, so a site is not unfairly penalized for a check we
// did not perform.
import type { SeoAnalysisResult } from "./types";

type PartialResult = Omit<SeoAnalysisResult, "overallScore" | "scores">;

export function computeScores(r: PartialResult) {
  // ON-PAGE (0-100)
  let onPage = 0;
  if (r.title.status === "ok") onPage += 40;
  else if (r.title.status !== "missing") onPage += 15;
  if (r.metaDescription.status === "ok") onPage += 30;
  else if (r.metaDescription.status !== "missing") onPage += 10;
  if (r.wordCount >= 300) onPage += 20;
  else if (r.wordCount >= 100) onPage += 10;
  const totalLinks = r.links.total || 1;
  const linkTitleRatio = 1 - r.links.missingTitle / totalLinks;
  onPage += Math.round(linkTitleRatio * 10);

  // TECHNICAL (0-100)
  let technical = 0;
  if (r.technical.gzip) technical += 30;
  if (r.technical.hasSitemap) technical += 30;
  if (r.technical.responseTimeMs < 500) technical += 40;
  else if (r.technical.responseTimeMs < 800) technical += 25;
  else if (r.technical.responseTimeMs < 1500) technical += 10;

  // CONTENT (0-100)
  let content = 0;
  if (r.fleschScore >= 60) content += 40;
  else if (r.fleschScore >= 40) content += 20;
  const topKw = r.keywordDensity[0];
  if (topKw && topKw.density >= 0.5 && topKw.density <= 3) content += 30;
  else if (topKw && topKw.density > 0) content += 10;
  const hasH1 = r.headings.some((h) => h.level === 1);
  if (hasH1) content += 30;

  // IMAGES (0-100)
  let images = 100;
  if (r.images.total > 0) images = Math.round((1 - r.images.missingAlt / r.images.total) * 100);

  // MOBILE (0-100)
  const mobile = r.mobile.hasViewportMeta ? 100 : 0;

  // SPEED (0-100): Lighthouse score if the PageSpeed API ran, otherwise the
  // keyless performance measurement. Renormalize only if neither is available.
  const ds = r.pagespeed.desktop?.score ?? null;
  const mb = r.pagespeed.mobile?.score ?? null;
  const hasSpeed = ds !== null || mb !== null || (r.performance?.measured ?? false);
  let pagespeed = 0;
  if (ds !== null && mb !== null) pagespeed = Math.round((ds + mb) / 2);
  else if (ds !== null) pagespeed = ds;
  else if (mb !== null) pagespeed = mb;
  else if (r.performance?.measured) pagespeed = r.performance.score;

  const w = { onPage: 0.25, technical: 0.2, content: 0.2, images: 0.1, mobile: 0.1, pagespeed: hasSpeed ? 0.15 : 0 };
  const wSum = w.onPage + w.technical + w.content + w.images + w.mobile + w.pagespeed;
  const overallScore = Math.round(
    (onPage * w.onPage +
      technical * w.technical +
      content * w.content +
      images * w.images +
      mobile * w.mobile +
      pagespeed * w.pagespeed) /
      wSum,
  );

  return { overallScore, scores: { onPage, technical, content, images, mobile, pagespeed } };
}
