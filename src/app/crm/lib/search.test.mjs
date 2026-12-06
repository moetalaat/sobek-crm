// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupHits } from './search.ts';

test('groupHits keeps MODULE_KEYS order and the order within a module', () => {
  const hits = [
    { id: 1, name: 'Deal A', module: 'deals', sub: '' },
    { id: 2, name: 'Lead B', module: 'leads', sub: 'Acme' },
    { id: 3, name: 'Acme', module: 'accounts', sub: '' },
    { id: 4, name: 'Lead A', module: 'leads', sub: '' },
  ];
  const groups = groupHits(hits);
  assert.deepEqual(groups.map((g) => g.module), ['leads', 'accounts', 'deals']);
  assert.deepEqual(groups[0].hits.map((h) => h.id), [2, 4]);
});

test('groupHits of nothing is nothing', () => {
  assert.deepEqual(groupHits([]), []);
});
