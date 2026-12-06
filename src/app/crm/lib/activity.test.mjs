// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actorOptions, ago, activityUrl, dayLabel, groupByDay, leftOff, toFeedEntry } from './activity.ts';

const now = Date.parse('2026-12-04T15:00:00Z');
const cairo = 'Africa/Cairo';

test('ago', () => {
  assert.equal(ago(now - 30e3, now, 'UTC'), 'just now');
  assert.equal(ago(now - 5 * 60e3, now, 'UTC'), '5m ago');
  assert.equal(ago(now - 3 * 3600e3, now, 'UTC'), '3h ago');
  assert.equal(ago(now - 26 * 3600e3, now, 'UTC'), 'yesterday');
  assert.equal(ago(now - 3 * 86400e3, now, 'UTC'), '3 days ago');
  assert.equal(ago(now - 8 * 86400e3, now, 'UTC'), 'Nov 26');
  assert.equal(ago(now + 5e3, now, 'UTC'), 'just now');
});

test('dayLabel', () => {
  assert.equal(dayLabel(now, now, 'UTC'), 'Today');
  assert.equal(dayLabel(Date.parse('2026-11-30T10:00:00Z'), now, 'UTC'), 'Monday, November 30');
  assert.equal(dayLabel(Date.parse('2025-11-30T10:00:00Z'), now, 'UTC'), 'Sunday, November 30, 2025');
  assert.equal(dayLabel(Date.parse('2026-12-03T23:30:00Z'), now, cairo), 'Today');
  assert.equal(dayLabel(Date.parse('2026-12-03T23:30:00Z'), now, 'UTC'), 'Yesterday');
});

test('groupByDay and leftOff', () => {
  const items = [{ id: 3, at: now - 1e3, actor: 'Agent' }, { id: 2, at: now - 2e3, actor: 'Omar' }, { id: 1, at: now - 3e3, actor: 'Omar' }];
  assert.deepEqual(leftOff(items, 'Omar', now, 'UTC').since, { count: 1, actors: ['Agent'] });
  assert.equal(leftOff(items, 'Omar', now, 'UTC').entry.id, 2);
  assert.equal(leftOff(items, 'Omar', now, 'UTC').ago, 'just now');
  assert.equal(leftOff(items, 'Nobody', now, 'UTC'), null);
  assert.deepEqual(groupByDay(items, (i) => i.at, now, 'UTC').map((g) => g.label), ['Today']);
  const pair = [{ at: Date.parse('2026-12-03T22:30:00Z') }, { at: Date.parse('2026-12-03T21:30:00Z') }];
  assert.deepEqual(groupByDay(pair, (i) => i.at, now, cairo).map((g) => g.label), ['Today', 'Yesterday']);
  assert.deepEqual(groupByDay(pair, (i) => i.at, now, 'UTC').map((g) => g.label), ['Yesterday']);
  assert.deepEqual(groupByDay([], (i) => i.at, now, 'UTC'), []);
});

test('activityUrl', () => {
  assert.equal(activityUrl({ actor: '', module: 'leads', q: 'acme co' }, 41), '/api/crm/activity?module=leads&q=acme+co&before=41');
  assert.equal(activityUrl({ actor: '', module: '', q: '' }), '/api/crm/activity');
  assert.equal(activityUrl({ actor: 'Omar', module: 'deals', q: 'x' }), '/api/crm/activity?actor=Omar&module=deals&q=x');
});

test('actorOptions', () => {
  assert.deepEqual(actorOptions(['Agent', 'Omar'], 'Omar').map((o) => o.label), ['Everyone', 'Me', 'Agent']);
  assert.deepEqual(actorOptions(['Agent', 'Omar'], 'Omar').map((o) => o.value), ['', 'Omar', 'Agent']);
  assert.deepEqual(actorOptions(['Agent'], 'Omar').map((o) => o.label), ['Everyone', 'Me', 'Agent']);
});

test('toFeedEntry', () => {
  const e = toFeedEntry({ id: 7, at: 1, actor: 'Omar', recordId: null, module: 'deals', recordName: 'Big', text: 'Deal deleted', detail: null });
  assert.equal(e.deleted, true);
  assert.equal(e.link.href, '');
  assert.equal(e.link.label, 'Big');
  const f = toFeedEntry({ id: 8, at: 2, actor: 'Agent', recordId: 5, module: 'leads', recordName: 'Acme', text: 'Lead added', detail: 'x' });
  assert.equal(f.id, '8');
  assert.equal(f.deleted, false);
  assert.equal(f.link.href, '/crm/leads/5');
  assert.equal(f.detail, 'x');
});
