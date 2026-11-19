// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Keyword extraction + density. Part of the SEO engine.
import type { KeywordEntry } from "./types";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
  "of", "with", "by", "from", "as", "is", "was", "are", "were", "been",
  "be", "have", "has", "had", "do", "does", "did", "will", "would",
  "could", "should", "may", "might", "shall", "can", "need", "dare",
  "ought", "used", "it", "its", "he", "she", "they", "we", "you", "i",
  "me", "him", "her", "us", "them", "my", "your", "his", "our", "their",
  "this", "that", "these", "those", "what", "which", "who", "whom",
  "where", "when", "why", "how", "all", "each", "every", "both",
  "few", "more", "most", "other", "some", "such", "no", "not", "only",
  "same", "so", "than", "too", "very", "just", "because", "if", "then",
  "else", "about", "up", "out", "into", "through", "during", "before",
  "after", "above", "below", "between", "under", "again", "further",
  "once", "here", "there", "any", "also", "new", "get", "got",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function containsWord(text: string, keyword: string): boolean {
  return text.toLowerCase().includes(keyword);
}

export function extractKeywords(
  bodyText: string,
  titleText: string,
  h1Texts: string[],
  h2Texts: string[],
  metaDesc: string,
): KeywordEntry[] {
  const words = tokenize(bodyText);
  if (words.length === 0) return [];

  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);

  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  const h1Combined = h1Texts.join(" ");
  const h2Combined = h2Texts.join(" ");

  return sorted.map(([keyword, count]) => ({
    keyword,
    count,
    inTitle: containsWord(titleText, keyword),
    inH1: containsWord(h1Combined, keyword),
    inH2: containsWord(h2Combined, keyword),
    inMeta: containsWord(metaDesc, keyword),
    density: Math.round((count / words.length) * 10000) / 100,
  }));
}
