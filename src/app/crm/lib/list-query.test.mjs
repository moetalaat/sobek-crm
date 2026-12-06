// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseListState } from './list-state.ts';
import { queryRecords } from './list-query.ts';

const L = (id, data) => ({ id, module: 'leads', name: data.firstName ?? '', data, createdAt: id * 1000, updatedAt: id * 1000 });
const rows = [
  L(1, { firstName: 'Ann', status: 'New', city: 'Leeds', googleRating: 4.5, tags: 'Slow site, Reviews' }),
  L(2, { firstName: 'Bob', status: 'Replied', city: 'York' }),
  L(3, { firstName: 'Cy', status: null, city: 'leeds' }),
];
const ctx = { module: 'leads', labels: {}, touched: new Set([2]), now: 10_000 };
const ids = (p) => queryRecords(rows, parseListState(p, 'leads'), ctx).rows.map((r) => r.id);

test('search, filters, system filters and sort', () => {
  assert.deepEqual(ids({}), [3, 2, 1]);
  assert.deepEqual(ids({ q: 'LEEDS' }), [3, 1]);
  assert.deepEqual(ids({ 'f.status': 'in:(empty)' }), [3]);
  assert.deepEqual(ids({ 'f.googleRating': 'gt:4' }), [1]);
  assert.deepEqual(ids({ 'f.googleRating': 'gt:' }), [3, 2, 1]);
  assert.deepEqual(ids({ 'f.tags': 'contains:slow' }), [1]);
  assert.deepEqual(ids({ sys: 'touched' }), [2]);
  assert.deepEqual(ids({ sort: 'status' }), [1, 2, 3]);
  assert.deepEqual(ids({ sort: '-status' }), [2, 1, 3]);
});

test('tab counts, option counts, paging and an empty module', () => {
  assert.deepEqual(queryRecords(rows, parseListState({ v: 'New' }, 'leads'), ctx).tabCounts, { all: 3, New: 1, Replied: 1 });
  assert.deepEqual(queryRecords(rows, parseListState({}, 'leads'), ctx).optionCounts.status, { New: 1, Replied: 1, '': 1 });
  const p = queryRecords(rows, parseListState({ page: '9', size: '5' }, 'leads'), ctx);
  assert.deepEqual([p.page, p.pages, p.total], [1, 1, 3]);
  const none = queryRecords([], parseListState({}, 'leads'), ctx);
  assert.deepEqual(none.rows, []);
  assert.deepEqual([none.page, none.pages, none.total, none.tabCounts], [1, 1, 0, { all: 0 }]);
});

test('deals: lookups match and sort by the linked name; dates compare as dates', () => {
  const D = (id, data) => ({ id, module: 'deals', name: data.name, data, createdAt: id * 1000, updatedAt: id * 1000 });
  const deals = [D(1, { name: 'Big deal', account: 9, closingDate: '2026-12-01' }), D(2, { name: 'Small deal', account: null, closingDate: '2026-01-05' })];
  const dctx = { module: 'deals', labels: { 9: { name: 'Acme', module: 'accounts' } }, touched: new Set(), now: 10_000 };
  const dids = (p) => queryRecords(deals, parseListState(p, 'deals'), dctx).rows.map((r) => r.id);
  assert.deepEqual(dids({ q: 'acme' }), [1]);
  assert.deepEqual(dids({ sort: 'closingDate' }), [2, 1]);
  assert.deepEqual(dids({ 'f.closingDate': 'before:2026-06-01' }), [2]);
  assert.deepEqual(dids({ 'f.closingDate': 'on:' }), [2, 1]);
  assert.deepEqual(dids({ 'f.closingDate': 'on:2026-12-01' }), [1]);
  assert.deepEqual(dids({ 'f.closingDate': 'after:2026-06-01' }), [1]);
  assert.deepEqual(dids({ 'f.account': 'contains:acm' }), [1]);
  assert.deepEqual(dids({ 'f.account': 'empty' }), [2]);
  assert.deepEqual(dids({ sort: 'account' }), [1, 2]);
  assert.deepEqual(dids({ sort: '-account' }), [1, 2]);
});

test('text and number ops; a value that is not a number or a date adds no constraint', () => {
  assert.deepEqual(ids({ 'f.city': 'is:LEEDS' }), [3, 1]);
  assert.deepEqual(ids({ 'f.city': 'contains:yo' }), [2]);
  assert.deepEqual(ids({ 'f.city': 'is: ' }), [3, 2, 1]);
  assert.deepEqual(ids({ 'f.tags': 'empty' }), [3, 2]);
  assert.deepEqual(ids({ 'f.tags': 'is:slow site, reviews' }), [1]);
  assert.deepEqual(ids({ 'f.googleRating': 'notEmpty' }), [1]);
  assert.deepEqual(ids({ 'f.googleRating': 'lt:5' }), [1]);
  assert.deepEqual(ids({ 'f.googleRating': 'eq:4.5' }), [1]);
  assert.deepEqual(ids({ 'f.googleRating': 'gt:abc' }), [3, 2, 1]);
  assert.deepEqual(ids({ 'f.status': 'in:New|Replied' }), [2, 1]);
  assert.deepEqual(ids({ 'f.status': 'in:Replied', 'f.city': 'contains:york' }), [2]);
  const dated = [L(1, { firstName: 'A', socialChecked: '2026-03-02' }), L(2, { firstName: 'B', socialChecked: null })];
  const dq = (p) => queryRecords(dated, parseListState(p, 'leads'), ctx).rows.map((r) => r.id);
  assert.deepEqual(dq({ 'f.socialChecked': 'before:soon' }), [2, 1]);
  assert.deepEqual(dq({ 'f.socialChecked': 'before:2026-04-01' }), [1]);
  assert.deepEqual(dq({ 'f.socialChecked': 'notEmpty' }), [1]);
});

test('system filters: untouched, and created or modified in the last 7 days', () => {
  assert.deepEqual(ids({ sys: 'untouched' }), [3, 1]);
  const DAY = 86_400_000;
  const now = 30 * DAY;
  const R = (id, created, updated) => ({ ...L(id, { firstName: `R${id}` }), createdAt: now - created * DAY, updatedAt: now - updated * DAY });
  const recs = [R(1, 20, 1), R(2, 3, 3), R(3, 8, 8)];
  const sq = (sys) => queryRecords(recs, parseListState({ sys }, 'leads'), { ...ctx, touched: new Set([1]), now }).rows.map((r) => r.id);
  assert.deepEqual(sq('created7'), [2]);
  assert.deepEqual(sq('modified7'), [2, 1]);
  assert.deepEqual(sq('modified7,untouched'), [2]);
  assert.deepEqual(sq('created7,modified7,touched'), []);
});

test('the tab narrows the rows; tab counts follow search and filters; option counts ignore field filters and the tab', () => {
  assert.deepEqual(ids({ v: 'New' }), [1]);
  const r = queryRecords(rows, parseListState({ q: 'leeds', 'f.status': 'in:New', v: 'New', sys: 'untouched' }, 'leads'), ctx);
  assert.deepEqual(r.rows.map((x) => x.id), [1]);
  assert.deepEqual(r.tabCounts, { all: 1, New: 1 });
  assert.deepEqual(r.optionCounts.status, { New: 1, '': 1 });
  assert.deepEqual(r.optionCounts.rating, { '': 2 });
  assert.equal('city' in r.optionCounts, false);
});

test('board view: every match, with no tab and no paging', () => {
  const board = queryRecords(rows, parseListState({ view: 'kanban', v: 'New', size: '5', page: '2' }, 'leads'), ctx);
  assert.deepEqual([board.rows.map((r) => r.id), board.page, board.pages, board.total], [[3, 2, 1], 1, 1, 3]);
  assert.deepEqual(board.ids, [3, 2, 1]);
});

test('ids: every match on every page, in list order, after search, filters and the tab', () => {
  const many = Array.from({ length: 12 }, (_, i) => L(i + 1, { firstName: `P${i + 1}`, status: i % 2 ? 'New' : 'Replied' }));
  const q = (p) => queryRecords(many, parseListState(p, 'leads'), ctx);
  const second = q({ size: '5', page: '2' });
  assert.deepEqual(second.rows.map((r) => r.id), [7, 6, 5, 4, 3]);
  assert.deepEqual(second.ids, [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(q({ v: 'New', size: '5' }).ids, [12, 10, 8, 6, 4, 2]);
  assert.deepEqual(q({ 'f.status': 'in:Replied', sort: 'name' }).ids, [1, 11, 3, 5, 7, 9]);
  assert.deepEqual(q({ q: 'nobody' }).ids, []);
});

test('paging: pages of the size, and a page past the end clamped to the last', () => {
  const many = Array.from({ length: 12 }, (_, i) => L(i + 1, { firstName: `P${i + 1}` }));
  const q = (p) => queryRecords(many, parseListState(p, 'leads'), ctx);
  const second = q({ size: '5', page: '2' });
  assert.deepEqual([second.rows.map((r) => r.id), second.page, second.pages, second.total], [[7, 6, 5, 4, 3], 2, 3, 12]);
  const last = q({ size: '5', page: '999' });
  assert.deepEqual([last.rows.map((r) => r.id), last.page], [[2, 1], 3]);
});

test('sort: empties last both ways, ties by id descending, names lowercased', () => {
  assert.deepEqual(ids({ sort: 'googleRating' }), [1, 3, 2]);
  assert.deepEqual(ids({ sort: '-googleRating' }), [1, 3, 2]);
  assert.deepEqual(ids({ sort: 'city' }), [3, 1, 2]);
  assert.deepEqual(ids({ sort: '-city' }), [2, 3, 1]);
  assert.deepEqual(ids({ sort: 'name' }), [1, 2, 3]);
  assert.deepEqual(ids({ sort: '-name' }), [3, 2, 1]);
  assert.deepEqual(ids({ sort: 'createdAt' }), [1, 2, 3]);
  const named = [L(1, { firstName: 'bob' }), L(2, { firstName: 'Alice' }), L(3, { firstName: 'Carl' })];
  assert.deepEqual(queryRecords(named, parseListState({ sort: 'name' }, 'leads'), ctx).rows.map((r) => r.id), [2, 1, 3]);
});
