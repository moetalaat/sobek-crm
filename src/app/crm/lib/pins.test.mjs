// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatRows, readPins, togglePin } from './pins.ts';
import { fakeStorage } from './test-helpers.mjs';

test('togglePin adds and removes an id, keeping the rest in order', () => {
  const st = fakeStorage(null);
  assert.deepEqual(togglePin(st, 4), [4]);
  assert.deepEqual(togglePin(st, 7), [4, 7]);
  assert.deepEqual(togglePin(st, 4), [7]);
  assert.deepEqual(readPins(st), [7]);
});

test('readPins: bad JSON, wrong types and no storage give []', () => {
  assert.deepEqual(readPins(fakeStorage('{bad')), []);
  assert.deepEqual(readPins(fakeStorage('{"a":1}')), []);
  assert.deepEqual(readPins(fakeStorage('[4,"x",null,7.5,-1,9]')), [4, 9]);
  assert.deepEqual(readPins(null), []);
});

test('togglePin still answers when the storage refuses to write', () => {
  const st = { getItem: () => '[1]', setItem: () => { throw new Error('full'); } };
  assert.deepEqual(togglePin(st, 2), [1, 2]);
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => {} };
  assert.deepEqual(readPins(broken), []);
});

test('chatRows: id, pinned flag, provider mark and relative time', () => {
  const now = Date.now();
  const rows = chatRows([{ id: 4, title: 'Hi', provider: 'anthropic', model: 'm', updatedAt: now }], [4], { anthropic: '/brands/claude.svg' }, now, 'UTC');
  assert.deepEqual([rows[0].id, rows[0].isPinned, rows[0].mark, rows[0].timestamp], ['4', true, '/brands/claude.svg', 'just now']);
  const other = chatRows([{ id: 5, title: 'x', provider: 'openai', model: 'm', updatedAt: now - 5 * 60e3 }], [4], {}, now, 'UTC');
  assert.deepEqual([other[0].isPinned, other[0].mark, other[0].timestamp, other[0].model], [false, undefined, '5m ago', 'm']);
});
