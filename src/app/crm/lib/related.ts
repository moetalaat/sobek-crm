// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { display, fieldOf, isClosed } from '@/lib/crmTypes';
import type { CrmRecord, Labels, ModuleKey } from '@/lib/crmTypes';
import { wallClock } from '@/app/crm/lib/time';

// Related records on the record page (checklist C12): the values a row shows, open and closed, the latest draft.

const ROW_FIELDS: Partial<Record<ModuleKey, string[]>> = {
  contacts: ['title', 'email'],
  deals: ['stage', 'amount'],
  messages: ['channel', 'status'],
  offerings: ['type', 'status'],
  tasks: ['status', 'due'],
  meetings: ['from'],
  calls: ['status', 'start'],
};

/** The values a related row shows after the name, per module; empty ones are left out. */
export function relatedValues(r: Pick<CrmRecord, 'module' | 'data'>, labels: Labels): string[] {
  return (ROW_FIELDS[r.module] ?? [])
    .map((key) => display(fieldOf(r.module, key), r.data[key], labels))
    .filter((v) => v !== '');
}

/** Whether the record is closed. A meeting is closed once its end (else its start) has passed on the wall clock of
 *  tz at `now`; the others by `isClosed`. Fixed to `now` and tz so the server and the browser agree. */
export function closedAt(r: CrmRecord, now: number, tz: string): boolean {
  if (r.module !== 'meetings') return isClosed(r);
  const end = String(r.data.to || r.data.from || '');
  return !!end && end < wallClock(now, tz);
}

/** The open records, then the closed ones, each in the order given. */
export function splitOpenClosed(rs: CrmRecord[], now: number, tz: string): { open: CrmRecord[]; closed: CrmRecord[] } {
  const open: CrmRecord[] = [];
  const closed: CrmRecord[] = [];
  for (const r of rs) (closedAt(r, now, tz) ? closed : open).push(r);
  return { open, closed };
}

/** The most recently updated related message whose status is Draft. */
export function latestDraft(related: CrmRecord[]): CrmRecord | null {
  let best: CrmRecord | null = null;
  for (const r of related) {
    if (r.module === 'messages' && r.data.status === 'Draft' && (!best || r.updatedAt > best.updatedAt)) best = r;
  }
  return best;
}

/** Whether a finding's source is a web address, which alone shows as a link (http and https: never javascript: or
 *  data:); any other source shows as plain text. */
export function webSource(source: string | null | undefined): source is string {
  return !!source && /^https?:\/\//i.test(source);
}

/** A finding's source link as shown: without the protocol and "www.", at most 60 characters. */
export function sourceLabel(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60);
}
