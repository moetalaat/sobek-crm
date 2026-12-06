// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TZ_COOKIE, safeZone, fmtTime, fmtDay, dayKey, wallClock } from './time.ts';

const now = Date.parse('2026-12-04T15:00:00Z');
const cairo = 'Africa/Cairo';

test('the cookie name', () => assert.equal(TZ_COOKIE, 'tz'));

test('safeZone keeps a real zone and falls back to UTC', () => {
  assert.equal(safeZone('Mars/Olympus'), 'UTC');
  assert.equal(safeZone(undefined), 'UTC');
  assert.equal(safeZone(null), 'UTC');
  assert.equal(safeZone(''), 'UTC');
  assert.equal(safeZone(cairo), cairo);
});

test('fmtTime prints the zone\'s clock with a plain space', () => {
  assert.equal(fmtTime(Date.parse('2026-12-04T13:07:00Z'), cairo), '3:07 PM');
  assert.equal(fmtTime(Date.parse('2026-12-04T13:07:00Z'), 'UTC'), '1:07 PM');
  assert.ok(!/[  ]/.test(fmtTime(now, 'UTC')));
});

test('fmtDay adds the year only when it is not this year', () => {
  assert.equal(fmtDay(Date.parse('2026-11-30T10:00:00Z'), 'UTC', now), 'Nov 30');
  assert.equal(fmtDay(Date.parse('2025-11-30T10:00:00Z'), 'UTC', now), 'Nov 30, 2025');
});

test('dayKey is the calendar day in the zone', () => {
  assert.equal(dayKey(Date.parse('2026-12-03T23:30:00Z'), cairo), '2026-12-04');
  assert.equal(dayKey(Date.parse('2026-12-03T23:30:00Z'), 'UTC'), '2026-12-03');
});

test('wallClock prints the zone\'s clock as YYYY-MM-DDTHH:mm', () => {
  assert.equal(wallClock(Date.UTC(2026, 11, 5, 8, 30), 'Africa/Cairo'), '2026-12-05T10:30');
  assert.equal(wallClock(Date.UTC(2026, 11, 5, 0, 5), 'UTC'), '2026-12-05T00:05');
  assert.equal(wallClock(Date.UTC(2026, 11, 4, 23, 30), 'Africa/Cairo'), '2026-12-05T01:30');
});
