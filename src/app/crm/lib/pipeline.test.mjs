// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeStorage } from './test-helpers.mjs';
import {
  OPTIONAL_COLUMNS,
  PIPELINE_STATUSES,
  cityOptions,
  dropCheck,
  filterCards,
  pillFor,
  pitchMessages,
  readShow,
  tagCounts,
  visibleColumns,
  writeShow,
} from './pipeline.ts';

const card = (o) => ({ id: 1, name: 'Ann Lee', status: 'New', city: 'Leeds, UK', niche: 'Plumbers', rating: null, reviews: null, tags: '', channels: {}, offerings: [], hasOffering: false, drafts: 0, sent: 0, replied: false, findings: 0, updatedAt: 1, ...o });
const M = (id, status, createdAt) => ({ id, module: 'messages', name: 'm' + id, data: { status }, createdAt, updatedAt: createdAt });

test('a drop: Ready to pitch needs an offering; the own column does nothing', () => {
  assert.deepEqual(dropCheck(card({}), 'Ready to pitch'), { ok: false, reason: 'Add an offering first' });
  assert.deepEqual(dropCheck(card({ hasOffering: true }), 'Ready to pitch'), { ok: true });
  assert.deepEqual(dropCheck(card({}), 'New'), { ok: false, reason: null });
  assert.deepEqual(dropCheck(card({}), 'Contacted'), { ok: true });
});

test('filters match name, city, niche and tags; tags match any picked; the city is exact', () => {
  const cs = [card({ id: 1, tags: 'Slow site, Reviews' }), card({ id: 2, name: 'Bob', tags: 'reviews', city: 'York, UK', niche: 'Dentists' }), card({ id: 3, name: 'Cy' })];
  assert.deepEqual(filterCards(cs, { q: 'DENT', tags: [], city: null }).map((c) => c.id), [2]);
  assert.deepEqual(filterCards(cs, { q: '', tags: ['Reviews'], city: null }).map((c) => c.id), [1, 2]);
  assert.deepEqual(filterCards(cs, { q: 'slow', tags: [], city: 'Leeds, UK' }).map((c) => c.id), [1]);
  assert.deepEqual(filterCards(cs, { q: '  ', tags: [], city: null }).map((c) => c.id), [1, 2, 3]);
  assert.deepEqual(tagCounts(cs), [{ tag: 'Reviews', count: 2 }, { tag: 'Slow site', count: 1 }]);
  assert.deepEqual(cityOptions(cs), ['Leeds, UK', 'York, UK']);
  assert.deepEqual(tagCounts([card({ tags: 'zeta, Alpha' }), card({ tags: 'ZETA' })]), [{ tag: 'Alpha', count: 1 }, { tag: 'zeta', count: 2 }]);
});

test('the pill: Replied, else Sent, else Draft ready', () => {
  assert.deepEqual([pillFor(card({ replied: true, sent: 1 })), pillFor(card({ sent: 1, drafts: 1 })), pillFor(card({ drafts: 1 })), pillFor(card({}))], ['Replied', 'Sent', 'Draft ready', null]);
});

test('the columns: the optional ones only when ticked; the saved choice keeps only optional ones', () => {
  assert.deepEqual(OPTIONAL_COLUMNS, ['New', 'Not a fit', 'Lost']);
  assert.equal(PIPELINE_STATUSES.length, 8);
  assert.deepEqual(visibleColumns([]), ['Pending offering', 'Ready to pitch', 'Contacted', 'Replied', 'Qualified']);
  assert.deepEqual(visibleColumns(['Lost', 'New']), ['New', 'Pending offering', 'Ready to pitch', 'Contacted', 'Replied', 'Qualified', 'Lost']);
  assert.deepEqual(readShow(fakeStorage('["Lost","Bogus"]')), ['Lost']);
  assert.deepEqual(readShow(fakeStorage('nonsense')), []);
  assert.deepEqual(readShow(fakeStorage('{"a":1}')), []);
  assert.deepEqual(readShow(fakeStorage()), []);
  assert.deepEqual(readShow(null), []);
  const s = fakeStorage();
  writeShow(s, ['Lost', 'Bogus']);
  assert.equal(s.getItem('crm.pipeline.show'), '["Lost"]');
  assert.doesNotThrow(() => writeShow(null, ['Lost']));
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(readShow(broken), []);
  assert.doesNotThrow(() => writeShow(broken, ['Lost']));
});

test('the pitch messages: unsent oldest first; none unsent gives the newest', () => {
  assert.deepEqual(pitchMessages([M(1, 'Sent', 5), M(2, 'Draft', 3), M(3, null, 1)]).map((m) => m.id), [3, 2]);
  assert.deepEqual(pitchMessages([M(1, 'Sent', 5), M(2, 'Replied', 9)]).map((m) => m.id), [2]);
  assert.deepEqual(pitchMessages([M(5, 'Ready', 2), M(4, 'Draft', 2)]).map((m) => m.id), [4, 5]);
  assert.deepEqual(pitchMessages([]), []);
});
