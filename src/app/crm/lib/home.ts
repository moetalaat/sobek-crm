// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { fieldOf, fmtMoney, isClosed } from '@/lib/crmTypes';
import type { CrmRecord, ModuleKey } from '@/lib/crmTypes';
import { dayKey, wallClock } from './time';

// What Home shows (checklist A3), from the niche-scoped records in listRecords() order. Today and the clock are the
// viewer's zone; "new this week" is a timestamp window.

export type Kpi = { label: string; value: string; sub: string };
/** `value` is the bar's length: the amount sum for deals, the count for leads. */
export type Bar = { label: string; color: string; count: number; value: number };
export type HomeData = {
  kpis: Kpi[];
  openTasks: CrmRecord[];
  toSend: CrmRecord[];
  byStage: Bar[];
  byStatus: Bar[];
  recentLeads: CrmRecord[];
  upcoming: CrmRecord[];
};

const CAP = 12;
const DAY = 864e5;
const money = (x: number) => fmtMoney(x) || fmtMoney(0);
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const amount = (r: CrmRecord) => (Number.isFinite(Number(r.data.amount)) ? Number(r.data.amount) : 0);

function bars(rows: CrmRecord[], module: ModuleKey, key: string, sum: boolean): Bar[] {
  return (fieldOf(module, key)?.options ?? []).map((o) => {
    const of = rows.filter((r) => r.data[key] === o.v);
    return { label: o.v, color: o.c ?? 'var(--s8)', count: of.length, value: sum ? of.reduce((s, r) => s + amount(r), 0) : of.length };
  });
}

export function homeData(all: CrmRecord[], now: number, zone: string): HomeData {
  const of = (m: ModuleKey) => all.filter((r) => r.module === m);
  const leads = of('leads');
  const messages = of('messages');
  const deals = of('deals');
  const today = dayKey(now, zone);
  const clock = wallClock(now, zone);

  const toSend = messages.filter((r) => r.data.status === 'Draft' || r.data.status === 'Ready');
  const since = dayKey(now - 30 * DAY, zone);
  const sent = messages.filter((r) => ['Sent', 'Replied', 'No reply'].includes(str(r.data.status)) && str(r.data.sentOn) >= since && !!r.data.sentOn);
  const replied = sent.filter((r) => r.data.status === 'Replied').length;

  const open = deals.filter((r) => r.data.stage !== 'Closed won' && r.data.stage !== 'Closed lost');
  const monthStart = today.slice(0, 8) + '01';
  const won = deals.filter((r) => r.data.stage === 'Closed won' && (str(r.data.closingDate) || dayKey(r.updatedAt, zone)) >= monthStart);
  const sum = (rows: CrmRecord[]) => rows.reduce((s, r) => s + amount(r), 0);

  const kpis: Kpi[] = [
    { label: 'Leads', value: String(leads.length), sub: `${leads.filter((r) => r.createdAt >= now - 7 * DAY).length} new this week` },
    {
      label: 'Ready to pitch',
      value: String(leads.filter((r) => r.data.status === 'Ready to pitch').length),
      sub: `${plural(toSend.length, 'message')} to send`,
    },
    {
      label: 'Sent, 30 days',
      value: String(sent.length),
      sub: sent.length ? `${Math.round((replied / sent.length) * 100)}% replied` : 'No messages sent',
    },
    { label: 'Open pipeline', value: money(sum(open)), sub: plural(open.length, 'open deal') },
    { label: 'Won this month', value: money(sum(won)), sub: plural(won.length, 'deal') },
  ];

  const openTasks = of('tasks')
    .filter((r) => !isClosed(r))
    .map((r, i) => ({ r, i, due: str(r.data.due) }))
    .sort((a, b) => (a.due && b.due ? (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) : a.due ? -1 : b.due ? 1 : 0) || a.i - b.i)
    .map((x) => x.r);

  const upcoming = of('meetings')
    .filter((r) => { const end = str(r.data.to) || str(r.data.from); return !end || end >= clock; })
    .map((r, i) => ({ r, i, from: str(r.data.from) }))
    .sort((a, b) => (a.from && b.from ? (a.from < b.from ? -1 : a.from > b.from ? 1 : 0) : a.from ? -1 : b.from ? 1 : 0) || a.i - b.i)
    .map((x) => x.r);

  return {
    kpis,
    openTasks: openTasks.slice(0, CAP),
    toSend: toSend.slice(0, CAP),
    byStage: bars(deals, 'deals', 'stage', true),
    byStatus: bars(leads, 'leads', 'status', false),
    recentLeads: [...leads].sort((a, b) => b.createdAt - a.createdAt).slice(0, CAP),
    upcoming: upcoming.slice(0, CAP),
  };
}
