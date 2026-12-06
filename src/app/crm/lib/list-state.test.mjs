// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '@/lib/crmTypes';
import {
  DEFAULT_SIZE,
  OP_LABELS,
  OPS_BY_TYPE,
  PAGE_SIZES,
  columnKeys,
  filterableFields,
  listStateToParams,
  parseListState,
  patchListState,
  readColumns,
} from './list-state.ts';

test('page sizes and the default size', () => {
  assert.deepEqual(PAGE_SIZES, [5, 10, 25, 50, 100, 200]);
  assert.equal(DEFAULT_SIZE, 50);
});

test('parseListState reads search, filters, system filters, sort, page, size and tab', () => {
  const s = parseListState({ q: 'acme', 'f.status': 'in:New|(empty)', sys: 'touched,untouched', sort: '-firstName', page: '2', size: '25', v: 'Replied' }, 'leads');
  assert.equal(s.q, 'acme');
  assert.deepEqual(s.filters, [{ key: 'status', op: 'in', values: ['New', ''] }]);
  assert.deepEqual(s.system, ['untouched']);
  assert.deepEqual([s.sort, s.page, s.size, s.tab], [{ key: 'firstName', dir: 'desc' }, 2, 25, 'Replied']);
  assert.equal(s.view, 'table');
});

test('parseListState drops bad input', () => {
  const bad = parseListState({ page: '-3', size: '7', v: 'Nonsense', view: 'kanban', 'f.bogus': 'is:x', 'f.email': 'gt:3', 'f.status': 'in:Nope', sort: '-nothing' }, 'contacts');
  assert.deepEqual([bad.page, bad.size, bad.tab, bad.view, bad.filters, bad.sort], [1, 50, null, 'table', [], { key: 'createdAt', dir: 'desc' }]);
});

test('listStateToParams leaves out the defaults', () => {
  assert.equal(listStateToParams(parseListState({}, 'leads')).toString(), '');
  assert.equal(listStateToParams(parseListState({ q: 'a b', 'f.city': 'contains:le' }, 'leads')).toString(), 'q=a+b&f.city=contains%3Ale');
  assert.equal(listStateToParams(parseListState({ size: '10' }, 'leads', 10), 10).toString(), '');
  assert.equal(listStateToParams(parseListState({ q: '   ' }, 'leads')).toString(), '');
});

test('the URL round-trips, written in the order q, f. (field order), sys, sort, page, size, v, view', () => {
  const s = parseListState(
    { view: 'kanban', v: 'New', size: '10', page: '3', sort: 'city', sys: 'created7,touched', 'f.googleRating': 'gt:4', 'f.status': 'in:Replied|New|(empty)', 'f.city': 'notEmpty', q: 'dent' },
    'leads',
  );
  assert.deepEqual(s.filters.map((f) => f.key), ['status', 'googleRating', 'city']);
  assert.deepEqual(s.filters[0].values, ['New', 'Replied', '']);
  assert.deepEqual(s.system, ['touched', 'created7']);
  assert.equal(s.view, 'board');
  const out = listStateToParams(s);
  assert.deepEqual([...out.keys()], ['q', 'f.status', 'f.googleRating', 'f.city', 'sys', 'sort', 'page', 'size', 'v', 'view']);
  assert.equal(out.get('f.status'), 'in:New|Replied|(empty)');
  assert.equal(out.get('view'), 'kanban');
  assert.deepEqual(parseListState(Object.fromEntries(out), 'leads'), s);
});

test('filters: the ops each field type allows, values, and what gets dropped', () => {
  const f = (p, m = 'leads') => parseListState(p, m).filters;
  assert.deepEqual(f({ 'f.city': 'empty' }), [{ key: 'city', op: 'empty' }]);
  assert.deepEqual(f({ 'f.city': 'notEmpty' }), [{ key: 'city', op: 'notEmpty' }]);
  assert.deepEqual(f({ 'f.googleRating': 'gt:' }), [{ key: 'googleRating', op: 'gt', value: '' }]);
  assert.deepEqual(f({ 'f.status': 'empty' }), []);
  assert.deepEqual(f({ 'f.status': 'in:' }), []);
  assert.deepEqual(f({ 'f.city': 'gt:3' }), []);
  assert.deepEqual(f({ 'f.city': 'contains' }), []);
  assert.deepEqual(f({ 'f.description': 'contains:roof' }), [{ key: 'description', op: 'contains', value: 'roof' }]);
  assert.deepEqual(f({ 'f.offerDetails': 'contains:x' }), []);
  assert.deepEqual(f({ 'f.closingDate': 'before:2026-06-01' }, 'deals'), [{ key: 'closingDate', op: 'before', value: '2026-06-01' }]);
  assert.deepEqual(f({ 'f.city': ['is:Leeds', 'is:York'] }), [{ key: 'city', op: 'is', value: 'Leeds' }]);
});

test('sort, page, size, tab and view edges', () => {
  const s = (p, m = 'leads', size) => parseListState(p, m, size);
  assert.deepEqual(s({ sort: 'name' }, 'deals').sort, { key: 'name', dir: 'asc' });
  assert.deepEqual(s({ sort: 'updatedAt' }).sort, { key: 'updatedAt', dir: 'asc' });
  assert.deepEqual(s({ sort: '-description' }).sort, { key: 'createdAt', dir: 'desc' });
  assert.equal(s({ page: 'abc' }).page, 1);
  assert.equal(s({ page: '0' }).page, 1);
  assert.equal(s({ page: '999' }).page, 999);
  assert.equal(s({}, 'leads', 10).size, 10);
  assert.equal(s({ size: '200' }, 'leads', 10).size, 200);
  assert.equal(s({ v: 'Closed won' }, 'deals').tab, 'Closed won');
  assert.equal(s({ v: 'New' }, 'meetings').tab, null);
  assert.equal(s({ view: 'kanban' }, 'deals').view, 'board');
  assert.equal(s({ view: 'board' }, 'deals').view, 'table');
  assert.deepEqual(s({ sys: 'untouched,bogus,modified7,touched' }).system, ['touched', 'modified7']);
});

test('patchListState: page back to 1 when q, filters, system, size or tab change; filters in field order', () => {
  const s = parseListState({ page: '3', sort: 'city' }, 'leads');
  assert.equal(patchListState('leads', s, { sort: { key: 'city', dir: 'desc' } }).page, 3);
  assert.equal(patchListState('leads', s, { view: 'board' }).page, 3);
  assert.equal(patchListState('leads', s, { q: '' }).page, 3);
  assert.equal(patchListState('leads', s, { page: 2 }).page, 2);
  for (const patch of [{ q: 'x' }, { filters: [{ key: 'city', op: 'empty' }] }, { system: ['touched'] }, { size: 10 }, { tab: 'New' }])
    assert.equal(patchListState('leads', s, patch).page, 1, JSON.stringify(patch));
  const next = patchListState('leads', s, { filters: [{ key: 'city', op: 'empty' }, { key: 'status', op: 'in', values: ['New'] }] });
  assert.deepEqual(next.filters.map((x) => x.key), ['status', 'city']);
  assert.deepEqual(s.page, 3);
});

test('filterableFields: every field but textareas, plus description', () => {
  const keys = filterableFields('leads').map((f) => f.key);
  assert.ok(keys.includes('description'));
  assert.ok(keys.includes('status') && keys.includes('tags'));
  assert.ok(!keys.includes('offerDetails'));
  assert.ok(!filterableFields('messages').some((f) => f.key === 'body'));
});

test('OPS_BY_TYPE and OP_LABELS', () => {
  assert.deepEqual(OPS_BY_TYPE.text, ['contains', 'is', 'empty', 'notEmpty']);
  assert.deepEqual(OPS_BY_TYPE.lookup, ['contains', 'is', 'empty', 'notEmpty']);
  assert.deepEqual(OPS_BY_TYPE.select, ['in']);
  assert.deepEqual(OPS_BY_TYPE.datetime, ['before', 'after', 'on', 'empty', 'notEmpty']);
  assert.deepEqual(OPS_BY_TYPE.currency, ['eq', 'gt', 'lt', 'empty', 'notEmpty']);
  assert.deepEqual(OP_LABELS, {
    contains: 'contains',
    is: 'is',
    empty: 'is empty',
    notEmpty: 'is not empty',
    before: 'is before',
    after: 'is after',
    on: 'is on',
    eq: '=',
    gt: '>',
    lt: '<',
  });
});

test('columnKeys: name, the fields in section order without textareas, then Created and Modified', () => {
  assert.deepEqual(columnKeys('deals').filter((k) => k === 'name'), ['name']);
  const keys = columnKeys('leads');
  assert.equal(keys[0], 'name');
  assert.deepEqual(keys.slice(-2), ['createdAt', 'updatedAt']);
  assert.ok(!keys.includes('description') && !keys.includes('offerDetails'));
  assert.deepEqual(columnKeys('messages'), ['name', 'subject', 'related', 'channel', 'status', 'to', 'sentOn', 'createdAt', 'updatedAt']);
});

test('readColumns: the saved visible keys with name first, unknown keys dropped, else the defaults', () => {
  assert.deepEqual(readColumns('leads', null), MODULES.leads.columns);
  assert.deepEqual(readColumns('leads', 'not json'), MODULES.leads.columns);
  assert.deepEqual(readColumns('leads', JSON.stringify(['city', 'bogus', 'name', 'city', 'updatedAt'])), ['name', 'city', 'updatedAt']);
  assert.deepEqual(readColumns('leads', JSON.stringify(['name'])), ['name']);
  assert.deepEqual(readColumns('leads', JSON.stringify(['bogus'])), MODULES.leads.columns);
  assert.deepEqual(readColumns('deals', JSON.stringify({ a: 1 })), MODULES.deals.columns);
});
