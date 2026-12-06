// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readDock, writeDock } from './dock.ts';
import { fakeStorage } from './test-helpers.mjs';

test('readDock: bad JSON, no storage or wrong types give a closed sheet with no chat', () => {
  assert.deepEqual(readDock(fakeStorage('{bad')), { open: false, chat: null });
  assert.deepEqual(readDock(null), { open: false, chat: null });
  assert.deepEqual(readDock(fakeStorage(null)), { open: false, chat: null });
  assert.deepEqual(readDock(fakeStorage('[1]')), { open: false, chat: null });
  assert.deepEqual(readDock(fakeStorage('{"open":"yes","chat":"7"}')), { open: false, chat: null });
  assert.deepEqual(readDock(fakeStorage('{"open":true,"chat":7}')), { open: true, chat: 7 });
});

test('writeDock merges a patch into what is stored, under crm-dock', () => {
  const keys = new Set();
  const inner = fakeStorage(null);
  const st = {
    getItem: (k) => (keys.add(k), inner.getItem(k)),
    setItem: (k, v) => (keys.add(k), inner.setItem(k, v)),
  };
  writeDock(st, { open: true });
  assert.deepEqual(readDock(st), { open: true, chat: null });
  writeDock(st, { chat: 7 });
  assert.deepEqual(readDock(st), { open: true, chat: 7 });
  writeDock(st, { open: false });
  assert.deepEqual(readDock(st), { open: false, chat: 7 });
  writeDock(st, { open: true, chat: null });
  assert.deepEqual(JSON.parse(inner.getItem()), { open: true, chat: null });
  assert.deepEqual([...keys], ['crm-dock']);
});

test('a missing or broken storage never throws', () => {
  assert.doesNotThrow(() => writeDock(null, { open: true }));
  const broken = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.deepEqual(readDock(broken), { open: false, chat: null });
  assert.doesNotThrow(() => writeDock(broken, { chat: 3 }));
});
