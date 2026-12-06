// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardColumns } from './board.ts';

const D = (id, stage, amount) => ({ id, module: 'deals', name: 'D' + id, data: { stage, amount }, createdAt: id, updatedAt: id });
const T = (id, status) => ({ id, module: 'tasks', name: 'T' + id, data: status === undefined ? {} : { status }, createdAt: id, updatedAt: id });

test('one column per option in order; None last, only when a record has no value; deals sum the amount', () => {
  const cols = boardColumns('deals', [D(1, 'Proposal sent', 100), D(2, 'Proposal sent', 50), D(3, null, 10)]);
  assert.deepEqual(cols.map((c) => c.label), ['Qualification', 'Needs analysis', 'Proposal sent', 'Negotiation', 'Closed won', 'Closed lost', 'None']);
  assert.deepEqual([cols[2].ids, cols[2].sum, cols[6].sum], [[1, 2], 150, 10]);
  assert.equal(boardColumns('tasks', []).some((c) => c.value === null), false);
});

test('columns carry their value and colour; None is grey with a null value', () => {
  const cols = boardColumns('deals', [D(1, '', 5), D(2, 'Closed won', '20'), D(3, 'Closed won')]);
  assert.deepEqual(cols[0], { value: 'Qualification', label: 'Qualification', color: 'var(--s8)', ids: [], sum: 0 });
  assert.deepEqual(cols[4], { value: 'Closed won', label: 'Closed won', color: 'var(--good)', ids: [2, 3], sum: 20 });
  assert.deepEqual(cols[6], { value: null, label: 'None', color: 'var(--s8)', ids: [1], sum: 5 });
});

test('other modules have no sum; a value no option has falls in None; records keep their order', () => {
  const cols = boardColumns('tasks', [T(9, 'Waiting'), T(4), T(7, 'Waiting'), T(5, 'Gone')]);
  assert.deepEqual(cols.map((c) => c.value), ['Not started', 'In progress', 'Waiting', 'Completed', 'Deferred', null]);
  assert.deepEqual([cols[2].ids, cols[5].ids], [[9, 7], [4, 5]]);
  assert.equal(cols.every((c) => c.sum === null), true);
  assert.deepEqual(boardColumns('contacts', []), []);
});
