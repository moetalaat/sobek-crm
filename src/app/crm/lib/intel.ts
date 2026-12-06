// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// The Intel tab's small rules (checklist D9).

export type ScoreTone = 'good' | 'warn' | 'bad' | 'none';

/** good from 80, warn from 60 (from 50 for the speed score), bad below, none without a score. */
export function scoreTone(score: number | null, speed = false): ScoreTone {
  if (score == null) return 'none';
  if (score >= 80) return 'good';
  return score >= (speed ? 50 : 60) ? 'warn' : 'bad';
}

/** A tone's colour: an option token, the same ones the dots and bars use. */
export const TONE_COLOR: Record<ScoreTone, string> = {
  good: 'var(--good)',
  warn: 'var(--s4)',
  bad: 'var(--bad)',
  none: 'var(--s8)',
};

/** A visibility bar is never emptier than 2, so it always shows. */
export function visibilityValue(v: number): number {
  return Math.max(2, v);
}

/** "#3", "Pending" while the search runs, "Not in top 20" when it is done and the business isn't there. */
export function rankText(rank: number | null | undefined, pending: boolean): string {
  if (pending) return 'Pending';
  return rank == null ? 'Not in top 20' : `#${rank}`;
}

/** The bar colour classes for a tone (a class per tone, so the stylesheet has each one). */
export const TONE_BAR: Record<ScoreTone, string> = {
  good: 'bg-[var(--good)]',
  warn: 'bg-[var(--s4)]',
  bad: 'bg-[var(--bad)]',
  none: 'bg-[var(--s8)]',
};

/** The searches the server runs when none are given (`defaultKeywords` in the analysis): the placeholder shows them. */
export function defaultSearches(niche: string, location: string): string[] {
  const city = location.split(',')[0].trim();
  const n = niche.trim().toLowerCase();
  return [`${n} ${city}`.toLowerCase(), `best ${n} in ${city}`.toLowerCase(), `${n} near me`];
}

/** The searches box as a list: one per line, trimmed, blanks and repeats dropped. */
export function searchList(text: string): string[] {
  return [
    ...new Set(
      text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    ),
  ];
}
