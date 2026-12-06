// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// Timestamps (ms) are always formatted in one zone that the server and the browser share, the viewer's, which the
// browser tells the server through the tz cookie. Wall-clock field values (date, datetime) carry no zone and don't use this.
export const TZ_COOKIE = 'tz';

/** v when Intl accepts it as a time zone, else UTC. */
export function safeZone(v: string | null | undefined): string {
  if (!v) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: v });
    return v;
  } catch {
    return 'UTC';
  }
}

const parts = (ts: number, tz: string, opts: Intl.DateTimeFormatOptions) => {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).formatToParts(ts)) out[p.type] = p.value;
  return out;
};

/** "3:07 PM", with a plain space whatever the runtime prints (Node and some browsers use U+202F). */
export function fmtTime(ts: number, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })
    .format(ts)
    .replace(/[  ]/g, ' ');
}

/** The calendar day in tz, "2026-12-04". */
export function dayKey(ts: number, tz: string): string {
  const p = parts(ts, tz, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
}

const yearIn = (ts: number, tz: string) => parts(ts, tz, { year: 'numeric' }).year;

/** "Nov 30", plus ", 2025" when the year in tz is not now's. */
export function fmtDay(ts: number, tz: string, now: number): string {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric' }).format(ts);
  return yearIn(ts, tz) === yearIn(now, tz) ? day : `${day}, ${yearIn(ts, tz)}`;
}

/** ts as a wall clock, "2026-12-05T10:30", in tz: what a meeting's from and to are compared with. */
export function wallClock(ts: number, tz: string): string {
  const p = parts(ts, tz, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
