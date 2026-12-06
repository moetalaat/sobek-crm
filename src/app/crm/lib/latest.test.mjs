// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLatest } from './latest.ts';
import { all, fakeStorage, stream } from './test-helpers.mjs';

test('only the newest ticket is latest', () => {
  const l = createLatest();
  const a = l.next();
  const b = l.next();
  assert.equal(l.isLatest(a), false);
  assert.equal(l.isLatest(b), true);
});

test('test helpers', async () => {
  const s = fakeStorage('v');
  assert.equal(s.getItem('any'), 'v');
  s.setItem('k', 'w');
  assert.equal(s.getItem('k'), 'w');
  assert.equal(fakeStorage().getItem('k'), null);
  const chunks = [];
  for await (const c of stream(['ab', 'c'])) chunks.push(new TextDecoder().decode(c));
  assert.deepEqual(chunks, ['ab', 'c']);
  async function* g() { yield 1; yield 2; }
  assert.deepEqual(await all(g()), [1, 2]);
});
