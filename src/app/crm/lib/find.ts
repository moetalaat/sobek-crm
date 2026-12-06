// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { isMid } from '@/lib/intel/types';
import type { Place, Search } from '@/lib/intel/types';
import { ago } from '@/app/crm/lib/activity';

// Find businesses (checklist D8): which rows of a search show, which picks stand, and the list's status text.

export type InCrm = { id: number; module: string };
export type FindRow = { place: Place; index: number; inCrm: InCrm | null };

const WORKER_SILENCE = 2 * 60 * 1000;

/** The places of a search that show: mid-level ones, or all; each with its index in `s.places` and its CRM match. */
export function visibleRows(s: Search, mode: 'mid' | 'all', crm: Record<number, InCrm>): FindRow[] {
  const rows = s.places.map((place, index): FindRow => ({ place, index, inCrm: crm[index] ?? null }));
  return mode === 'all' ? rows : rows.filter((r) => isMid(r.place, s.query));
}

/** The picks that are visible and not in the CRM: what the import may send. */
export function prunePicks(picks: Set<number>, rows: FindRow[]): Set<number> {
  const free = new Set(rows.filter((r) => !r.inCrm).map((r) => r.index));
  return new Set([...picks].filter((i) => free.has(i)));
}

/** The list item's second line: "Searching", "Waiting", "Failed", else "{n} found · {ago}" (ads left out of n). */
export function listStatus(s: Search, now: number, tz: string): string {
  if (s.status === 'running') return 'Searching';
  if (s.status === 'queued') return 'Waiting';
  if (s.status === 'error') return 'Failed';
  const found = `${s.places.filter((p) => !p.sponsored).length} found`;
  return s.at === null ? found : `${found} · ${ago(s.at, now, tz)}`;
}

/** Jobs wait and the browser worker has not pinged for 2 minutes, or ever. */
export function workerDown(q: { queued: number; running: number; workerSeen: number | null }, now: number): boolean {
  if (!q.queued && !q.running) return false;
  return q.workerSeen === null || now - q.workerSeen > WORKER_SILENCE;
}

export const searchTitle = (s: Search): string => `${s.query} in ${s.location}`;
