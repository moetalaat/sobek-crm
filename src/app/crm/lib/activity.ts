// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { LucideIcon } from 'lucide-react';
import type { ActivityItem } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { dayKey, fmtDay } from '@/app/crm/lib/time';

/** One row of the activity feed, whatever it came from (the global feed or a record's timeline). */
export type FeedEntry = {
  id: string;
  at: number;
  actor: string | null;
  text: string;
  detail?: string | null;
  icon: LucideIcon;
  link?: { href: string; label: string; icon: LucideIcon } | null;
  deleted?: boolean;
};

const MIN = 60e3;
const HOUR = 3600e3;
const DAY = 86400e3;

/** "just now", "5m ago", "3h ago", "yesterday", "3 days ago", else the date. */
export function ago(ts: number, now: number, tz: string): string {
  const d = now - ts;
  if (d < MIN) return 'just now';
  if (d < HOUR) return `${Math.floor(d / MIN)}m ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
  const days = Math.floor(d / DAY);
  if (days < 2) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return fmtDay(ts, tz, now);
}

/** The calendar day before key, as a key. */
function dayBefore(key: string): string {
  return new Date(Date.parse(key + 'T00:00:00Z') - DAY).toISOString().slice(0, 10);
}

/** "Today", "Yesterday", else "Monday, November 30" (plus ", 2025" when not this year), in tz. */
export function dayLabel(ts: number, now: number, tz: string): string {
  const key = dayKey(ts, tz);
  const today = dayKey(now, tz);
  if (key === today) return 'Today';
  if (key === dayBefore(today)) return 'Yesterday';
  const text = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(ts);
  return key.slice(0, 4) === today.slice(0, 4) ? text : `${text}, ${key.slice(0, 4)}`;
}

/** Consecutive items on the same day share a group; the order is kept. */
export function groupByDay<T>(items: T[], at: (t: T) => number, now: number, tz: string): { label: string; items: T[] }[] {
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const key = dayKey(at(item), tz);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: dayLabel(at(item), now, tz), items: [item] });
  }
  return groups.map(({ label, items }) => ({ label, items }));
}

/** The owner's newest entry and what others did since (items newest first), or null when the owner has none. */
export function leftOff(items: ActivityItem[], owner: string, now: number, tz: string) {
  const i = items.findIndex((e) => e.actor === owner);
  if (i < 0) return null;
  const later = items.slice(0, i);
  return {
    entry: items[i],
    ago: ago(items[i].at, now, tz),
    since: { count: later.length, actors: [...new Set(later.map((e) => e.actor))] },
  };
}

/** The activity page's filters; an empty string means any. */
export type ActivityFilters = { actor: string; module: string; q: string };

/** GET /api/crm/activity with the filters that are set (actor, module, q), then before (an entry id). */
export function activityUrl(f: ActivityFilters, before?: number): string {
  const p = new URLSearchParams();
  if (f.actor) p.set('actor', f.actor);
  if (f.module) p.set('module', f.module);
  if (f.q) p.set('q', f.q);
  if (before !== undefined) p.set('before', String(before));
  const qs = p.toString();
  return qs ? `/api/crm/activity?${qs}` : '/api/crm/activity';
}

/** A global feed row as a feed entry; the link is plain text (an empty href) once the record is gone. */
export function toFeedEntry(i: ActivityItem): FeedEntry {
  const icon = MODULE_ICONS[i.module];
  return {
    id: String(i.id),
    at: i.at,
    actor: i.actor,
    text: i.text,
    detail: i.detail,
    icon,
    link: { href: i.recordId === null ? '' : `/crm/${i.module}/${i.recordId}`, label: i.recordName, icon },
    deleted: i.recordId === null,
  };
}

/** "Everyone" (empty value), the owner as "Me", then the other actors. */
export function actorOptions(actors: string[], owner: string): { value: string; label: string }[] {
  return [
    { value: '', label: 'Everyone' },
    { value: owner, label: 'Me' },
    ...actors.filter((a) => a !== owner).map((a) => ({ value: a, label: a })),
  ];
}
