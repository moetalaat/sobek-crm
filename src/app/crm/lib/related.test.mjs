// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedAt, latestDraft, relatedValues, sourceLabel, splitOpenClosed, webSource } from './related.ts';

const rec = (id, module, data, updatedAt = id) => ({ id, module, name: 'x', data, createdAt: id, updatedAt });

test('relatedValues per module (C12)', () => {
  assert.deepEqual(relatedValues({ module: 'deals', data: { stage: 'Negotiation', amount: 1200 } }, {}), ['Negotiation', '$1,200']);
  assert.deepEqual(relatedValues({ module: 'contacts', data: { title: 'CEO', email: 'a@b.co' } }, {}), ['CEO', 'a@b.co']);
  assert.deepEqual(relatedValues({ module: 'messages', data: { channel: 'Email', status: 'Draft' } }, {}), ['Email', 'Draft']);
  assert.deepEqual(relatedValues({ module: 'offerings', data: { type: 'Website', status: 'Sent' } }, {}), ['Website', 'Sent']);
  const task = relatedValues({ module: 'tasks', data: { status: 'Waiting', due: '2026-12-05' } }, {});
  assert.equal(task[0], 'Waiting');
  assert.match(task[1], /^Dec 5/);
  assert.deepEqual(relatedValues({ module: 'meetings', data: { from: '2026-12-05T10:00' } }, {}).length, 1);
  assert.deepEqual(relatedValues({ module: 'calls', data: { status: 'Planned' } }, {}), ['Planned']);
  assert.deepEqual(relatedValues({ module: 'leads', data: { status: 'New' } }, {}), []);
});

test('closedAt: a meeting closes by its own wall clock in the viewer\'s zone', () => {
  const m = rec(1, 'meetings', { from: '2026-12-05T09:00', to: '2026-12-05T10:00' });
  assert.equal(closedAt(m, Date.UTC(2026, 11, 5, 7, 30), 'Africa/Cairo'), false);
  assert.equal(closedAt(m, Date.UTC(2026, 11, 5, 8, 30), 'Africa/Cairo'), true);
  assert.equal(closedAt(m, Date.UTC(2026, 11, 5, 7, 30), 'UTC'), false);
  assert.equal(closedAt(m, Date.UTC(2026, 11, 5, 8, 30), 'UTC'), false);
  assert.equal(closedAt(rec(2, 'meetings', { from: '2026-12-05T09:00' }), Date.UTC(2026, 11, 5, 8, 30), 'Africa/Cairo'), true);
  assert.equal(closedAt(rec(3, 'meetings', {}), 0, 'UTC'), false);
  assert.equal(closedAt(rec(4, 'tasks', { status: 'Deferred' }), 0, 'UTC'), true);
});

test('splitOpenClosed keeps order and uses closedAt', () => {
  const t = (id, status) => rec(id, 'tasks', { status });
  assert.deepEqual(splitOpenClosed([t(1, 'Completed'), t(2, 'Waiting')], 0, 'UTC').open.map((r) => r.id), [2]);
  assert.deepEqual(splitOpenClosed([t(1, 'Completed'), t(2, 'Waiting')], 0, 'UTC').closed.map((r) => r.id), [1]);
});

test('latestDraft picks the newest Draft message', () => {
  const m = (id, status, updatedAt) => rec(id, 'messages', { status }, updatedAt);
  assert.equal(latestDraft([m(1, 'Draft', 5), m(2, 'Sent', 9), m(3, 'Draft', 7)])?.id, 3);
  assert.equal(latestDraft([m(2, 'Sent', 9), rec(4, 'tasks', { status: 'Draft' }, 99)]), null);
  assert.equal(latestDraft([]), null);
});

test('sourceLabel strips the protocol and www and cuts at 60', () => {
  assert.equal(sourceLabel('https://www.example.com/a/very/long/path/that/goes/on/and/on/for/ever/and/more'), 'example.com/a/very/long/path/that/goes/on/and/on/for/ever/an');
  assert.equal(sourceLabel('http://example.com'), 'example.com');
});

test('webSource: only http and https sources are links', () => {
  assert.equal(webSource('https://example.com/a'), true);
  assert.equal(webSource('HTTP://example.com'), true);
  for (const s of ['javascript:alert(1)', 'data:text/html,hi', 'example.com/page', 'ftp://example.com', 'Phone call with the owner', '', null, undefined])
    assert.equal(webSource(s), false, String(s));
});
