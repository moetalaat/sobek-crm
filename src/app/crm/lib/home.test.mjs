// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeData } from './home.ts';
import { dayKey } from './time.ts';

const now = Date.now();
const DAY = 864e5;
const day = (n) => dayKey(now + n * DAY, 'UTC');
const R = (id, module, data, created = now) => ({ id, module, name: 'r' + id, data, createdAt: created, updatedAt: created });

test('homeData: figures, lists and bars', () => {
  const all = [
    R(1, 'leads', { status: 'Ready to pitch' }, now - 2 * DAY), R(2, 'leads', { status: 'New' }, now - 10 * DAY), R(3, 'leads', {}, now - DAY),
    R(4, 'messages', { status: 'Draft' }), R(5, 'messages', { status: 'Ready' }),
    R(6, 'messages', { status: 'Sent', sentOn: day(-10) }), R(7, 'messages', { status: 'Replied', sentOn: day(-3) }),
    R(8, 'messages', { status: 'No reply', sentOn: day(-1) }), R(9, 'messages', { status: 'Sent', sentOn: day(-40) }),
    R(10, 'deals', { stage: 'Negotiation', amount: 1000 }), R(11, 'deals', { stage: 'Closed won', amount: 500, closingDate: day(0) }),
    R(12, 'deals', { stage: 'Closed won', amount: 700, closingDate: '2020-01-01' }), R(13, 'deals', { stage: 'Proposal sent' }),
    R(14, 'tasks', { status: 'Completed', due: day(-1) }), R(15, 'tasks', { due: day(2) }), R(16, 'tasks', {}), R(17, 'tasks', { due: day(-1) }),
    R(18, 'meetings', { from: day(-1) + 'T10:00', to: day(-1) + 'T11:00' }), R(19, 'meetings', { from: day(1) + 'T10:00' }),
  ];
  const h = homeData(all, now, 'UTC');
  assert.deepEqual(h.kpis.map((k) => [k.label, k.value, k.sub]), [
    ['Leads', '3', '2 new this week'], ['Ready to pitch', '1', '2 messages to send'], ['Sent, 30 days', '3', '33% replied'],
    ['Open pipeline', '$1,000', '2 open deals'], ['Won this month', '$500', '1 deal'],
  ]);
  assert.deepEqual(h.openTasks.map((r) => r.id), [17, 15, 16]);
  assert.deepEqual(h.toSend.map((r) => r.id), [4, 5]);
  assert.deepEqual(h.upcoming.map((r) => r.id), [19]);
  assert.deepEqual(h.recentLeads.map((r) => r.id), [3, 1, 2]);
  assert.deepEqual(h.byStage.map((b) => [b.label, b.count, b.value]), [['Qualification', 0, 0], ['Needs analysis', 0, 0], ['Proposal sent', 1, 0], ['Negotiation', 1, 1000], ['Closed won', 2, 1200], ['Closed lost', 0, 0]]);
  assert.deepEqual(h.byStatus.find((b) => b.label === 'New'), { label: 'New', color: 'var(--s8)', count: 1, value: 1 });
  const empty = homeData([], now, 'UTC');
  assert.deepEqual([empty.kpis[2].sub, empty.kpis[3].value, empty.kpis[4].sub], ['No messages sent', '$0', '0 deals']);
});

test('homeData: a meeting without an end is judged in the viewer zone', () => {
  const at = Date.parse('2026-12-04T23:30:00Z');
  const all = [R(1, 'meetings', { from: '2026-12-05T00:30' })];
  assert.deepEqual(homeData(all, at, 'UTC').upcoming.map((r) => r.id), [1]);
  assert.deepEqual(homeData(all, at, 'Africa/Cairo').upcoming.map((r) => r.id), []);
});

test('homeData: lists are capped at 12', () => {
  const all = Array.from({ length: 20 }, (_, i) => R(i + 1, 'tasks', { due: day(i) }));
  assert.equal(homeData(all, now, 'UTC').openTasks.length, 12);
});
