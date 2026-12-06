// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { LEAD_TAGS, READY_STATUS, fieldOf, splitTags } from '@/lib/crmTypes';
import type { CrmRecord, Option, Values } from '@/lib/crmTypes';

// The pipeline board's logic (checklist D1 to D3): the card the server builds, the filters, the columns the owner
// ticked, the drop guard and the messages the lead sheet's Pitch tab shows.

export type PipeCard = {
  id: number;
  name: string;
  status: string;
  city: string;
  niche: string;
  rating: number | null;
  reviews: number | null;
  tags: string;
  channels: Values;
  offerings: string[];
  hasOffering: boolean;
  drafts: number;
  sent: number;
  replied: boolean;
  findings: number;
  updatedAt: number;
};

/** The lead status options, in column order. */
export const PIPELINE_STATUSES: Option[] = fieldOf('leads', 'status')?.options ?? [];
/** Statuses that pile up by nature, so they stay off the board until asked for. */
export const OPTIONAL_COLUMNS = ['New', 'Not a fit', 'Lost'];
export const SHOW_KEY = 'crm.pipeline.show';

/** The optional columns the owner ticked; blocked, missing or malformed storage means none. */
export function readShow(s: Pick<Storage, 'getItem'> | null): string[] {
  try {
    const list: unknown = JSON.parse(s?.getItem(SHOW_KEY) ?? '[]');
    return Array.isArray(list) ? OPTIONAL_COLUMNS.filter((c) => list.includes(c)) : [];
  } catch {
    return [];
  }
}

export function writeShow(s: Pick<Storage, 'setItem'> | null, show: string[]): void {
  try {
    s?.setItem(SHOW_KEY, JSON.stringify(show.filter((c) => OPTIONAL_COLUMNS.includes(c))));
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
}

/** The statuses shown as columns: every one but the optional ones that aren't ticked. */
export function visibleColumns(show: string[]): string[] {
  return PIPELINE_STATUSES.map((o) => o.v).filter((v) => !OPTIONAL_COLUMNS.includes(v) || show.includes(v));
}

const lower = (s: string) => s.toLowerCase();

/** The search, the picked tags (a card matches any of them) and the city, all of which must hold. */
export function filterCards(cards: PipeCard[], f: { q: string; tags: string[]; city: string | null }): PipeCard[] {
  const q = lower(f.q.trim());
  const picked = f.tags.map(lower);
  return cards.filter(
    (c) =>
      (!f.city || c.city === f.city) &&
      (!picked.length || splitTags(c.tags).some((t) => picked.includes(lower(t)))) &&
      (!q || lower(`${c.name} ${c.city} ${c.niche} ${c.tags}`).includes(q)),
  );
}

/** Every tag with the cards that carry it, alphabetical. Spellings are grouped; a suggested tag keeps its casing. */
export function tagCounts(cards: PipeCard[]): { tag: string; count: number }[] {
  const seen = new Map<string, { tag: string; count: number }>();
  for (const c of cards) {
    for (const t of splitTags(c.tags)) {
      const key = lower(t);
      const known = LEAD_TAGS.find((x) => lower(x) === key);
      const row = seen.get(key) ?? { tag: known ?? t, count: 0 };
      row.count += 1;
      seen.set(key, row);
    }
  }
  return [...seen.values()].sort((a, b) => a.tag.localeCompare(b.tag));
}

export function cityOptions(cards: PipeCard[]): string[] {
  return [...new Set(cards.map((c) => c.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** The card's pill: a reply wins over a send, which wins over a waiting draft. */
export function pillFor(c: PipeCard): 'Replied' | 'Sent' | 'Draft ready' | null {
  if (c.replied) return 'Replied';
  if (c.sent) return 'Sent';
  if (c.drafts) return 'Draft ready';
  return null;
}

/** Whether a card may go to a column. `reason: null` means it is already there: do nothing. */
export function dropCheck(c: PipeCard, to: string): { ok: true } | { ok: false; reason: string | null } {
  if (c.status === to) return { ok: false, reason: null };
  if (to === READY_STATUS && !c.hasOffering) return { ok: false, reason: 'Add an offering first' };
  return { ok: true };
}

const TO_SEND = ['Draft', 'Ready'];

/** The messages the Pitch tab steps through: the unsent ones, oldest first so an opening comes before its follow-up.
 *  With none unsent, only the newest message. */
export function pitchMessages(related: CrmRecord[]): CrmRecord[] {
  const unsent = related
    .filter((m) => !m.data.status || TO_SEND.includes(String(m.data.status)))
    .sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  if (unsent.length) return unsent;
  const newest = [...related].sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)[0];
  return newest ? [newest] : [];
}
