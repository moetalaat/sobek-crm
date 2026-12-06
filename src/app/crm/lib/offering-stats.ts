// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { CrmRecord } from '@/lib/crmTypes';

// What the offerings did (checklist B9). "Sent" is every offering that went out: status Sent, No answer, Replied,
// Approved or Rejected. "Answered" is Replied, Approved or Rejected. Draft, Ready and Shelved count only in Made.
// The rates are of the sent ones, '–' when none was sent. The breakdowns group by type and by niche (the trimmed
// value, case-sensitive, or "None"), most sent first, then most made.

export type StatRow = {
  key: string;
  made: number;
  sent: number;
  noAnswer: number;
  replied: number;
  approved: number;
  rejected: number;
  answerRate: string;
  approvalRate: string;
};

export type OfferingStats = {
  sent: number;
  noAnswer: number;
  replied: number;
  approved: number;
  rejected: number;
  answerRate: string;
  approvalRate: string;
  byType: StatRow[];
  byNiche: StatRow[];
};

type Tally = Omit<StatRow, 'key' | 'answerRate' | 'approvalRate'>;

const SENT = new Set(['Sent', 'No answer', 'Replied', 'Approved', 'Rejected']);

const tally = (): Tally => ({ made: 0, sent: 0, noAnswer: 0, replied: 0, approved: 0, rejected: 0 });

function add(t: Tally, status: unknown) {
  t.made += 1;
  if (typeof status !== 'string' || !SENT.has(status)) return;
  t.sent += 1;
  if (status === 'No answer') t.noAnswer += 1;
  else if (status === 'Replied') t.replied += 1;
  else if (status === 'Approved') t.approved += 1;
  else if (status === 'Rejected') t.rejected += 1;
}

const rate = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–');

const rates = (t: Tally) => ({
  answerRate: rate(t.replied + t.approved + t.rejected, t.sent),
  approvalRate: rate(t.approved, t.sent),
});

function breakdown(records: CrmRecord[], field: string): StatRow[] {
  const groups = new Map<string, Tally>();
  for (const r of records) {
    const key = String(r.data[field] ?? '').trim() || 'None';
    let t = groups.get(key);
    if (!t) groups.set(key, (t = tally()));
    add(t, r.data.status);
  }
  return [...groups]
    .map(([key, t]) => ({ key, ...t, ...rates(t) }))
    .sort((a, b) => b.sent - a.sent || b.made - a.made);
}

export function offeringStats(records: CrmRecord[]): OfferingStats {
  const all = tally();
  for (const r of records) add(all, r.data.status);
  return {
    sent: all.sent,
    noAnswer: all.noAnswer,
    replied: all.replied,
    approved: all.approved,
    rejected: all.rejected,
    ...rates(all),
    byType: breakdown(records, 'type'),
    byNiche: breakdown(records, 'industry'),
  };
}
