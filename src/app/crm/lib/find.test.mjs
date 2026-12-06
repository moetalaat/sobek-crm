// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listStatus, prunePicks, searchTitle, visibleRows, workerDown } from './find.ts';

const now = Date.now();
const P = (o) => ({ rank: 5, name: 'X', rating: 4.5, reviews: 100, sponsored: false, website: 'https://x.co', ...o });
const s = {
  key: 'k',
  query: 'Plumber',
  location: 'Leeds, UK',
  at: now - 3600e3,
  status: 'done',
  error: null,
  places: [P({}), P({ sponsored: true, rank: 0 }), P({ website: null }), P({ rating: 4.9 })],
};
const crm = { 3: { id: 9, module: 'leads' } };

test('visibleRows: mid-level keeps the index in the search, all lists everything with the CRM match (D8)', () => {
  assert.deepEqual(visibleRows(s, 'mid', {}).map((r) => r.index), [0]);
  assert.deepEqual(visibleRows(s, 'all', crm).map((r) => [r.index, !!r.inCrm]), [[0, false], [1, false], [2, false], [3, true]]);
  assert.equal(visibleRows(s, 'all', crm)[3].place, s.places[3]);
});

test('prunePicks keeps picks that are visible and not in the CRM (the D8 fix)', () => {
  const rows = visibleRows(s, 'all', crm).filter((r) => r.index !== 2);
  assert.deepEqual([...prunePicks(new Set([0, 2, 3]), rows)], [0]);
});

test('listStatus: running, waiting, failed, else the count without ads and the age', () => {
  assert.deepEqual(
    [
      listStatus(s, now, 'UTC'),
      listStatus({ ...s, status: 'running' }, now, 'UTC'),
      listStatus({ ...s, status: 'queued' }, now, 'UTC'),
      listStatus({ ...s, status: 'error' }, now, 'UTC'),
    ],
    ['3 found · 1h ago', 'Searching', 'Waiting', 'Failed'],
  );
  assert.equal(listStatus({ ...s, status: 'cached' }, now, 'UTC'), '3 found · 1h ago');
  assert.equal(listStatus({ ...s, at: null }, now, 'UTC'), '3 found');
});

test('workerDown: jobs wait and the worker was not seen for 2 minutes, or ever', () => {
  assert.equal(workerDown({ queued: 1, running: 0, workerSeen: null }, now), true);
  assert.equal(workerDown({ queued: 1, running: 0, workerSeen: now - 60e3 }, now), false);
  assert.equal(workerDown({ queued: 0, running: 1, workerSeen: now - 180e3 }, now), true);
  assert.equal(workerDown({ queued: 0, running: 0, workerSeen: null }, now), false);
});

test('searchTitle', () => {
  assert.equal(searchTitle(s), 'Plumber in Leeds, UK');
});
