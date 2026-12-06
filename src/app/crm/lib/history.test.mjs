// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backIndex, backTarget, isReturn, readHistory, readScroll, visit, writeHistory, writeScroll } from './history.ts';
import { fakeStorage } from './test-helpers.mjs';

test('visit: same URL, return, same path, push', () => {
  assert.deepEqual(visit(['/crm/leads'], '/crm/leads?q=a'), ['/crm/leads?q=a']); // same path replaces
  assert.deepEqual(visit(['/crm/leads'], '/crm/leads/4'), ['/crm/leads', '/crm/leads/4']);
  assert.deepEqual(visit(['/a', '/b'], '/a'), ['/a']); // a return pops
  assert.deepEqual(visit(visit(['/l', '/a'], '/b'), '/a'), ['/l', '/a']); // j then k
  assert.deepEqual(visit(['/a', '/b'], '/b'), ['/a', '/b']); // the last URL changes nothing
  assert.deepEqual(visit([], '/crm'), ['/crm']);
});

test('visit keeps the last 50 entries', () => {
  const long = Array.from({ length: 50 }, (_, i) => `/x/${i}`);
  const out = visit(long, '/y');
  assert.equal(out.length, 50);
  assert.equal(out[0], '/x/1');
  assert.equal(out[49], '/y');
  assert.equal(visit([...long, '/x/50'], '/x/50').length, 50);
});

test('backTarget skips create forms, else the fallback', () => {
  assert.equal(backTarget(['/crm/leads?q=a', '/crm/leads/new', '/crm/leads/4'], '/crm/leads'), '/crm/leads?q=a');
  assert.equal(backTarget(['/crm/leads/4'], '/crm/leads'), '/crm/leads');
  assert.equal(backTarget(['/crm/leads/new', '/crm/leads/4'], '/crm/leads'), '/crm/leads');
  assert.equal(backTarget([], '/crm/leads'), '/crm/leads');
  assert.equal(backIndex(['/crm/leads?q=a', '/crm/leads/new', '/crm/leads/4']), 0);
  assert.equal(backIndex(['/crm/leads/4']), -1);
});

test('isReturn: the URL before the last', () => {
  assert.equal(isReturn(['/crm/leads?q=a', '/crm/leads/4'], '/crm/leads?q=a'), true);
  assert.equal(isReturn(['/crm/leads?q=a', '/crm/leads/4'], '/crm/leads'), false);
  assert.equal(isReturn(['/crm/leads'], '/crm/leads'), false);
});

test('readHistory and readScroll survive junk', () => {
  assert.deepEqual(readHistory(fakeStorage('["/a",3,"/b"]')), ['/a', '/b']);
  assert.deepEqual(readHistory(fakeStorage('{bad')), []);
  assert.deepEqual(readHistory(fakeStorage('{"a":1}')), []);
  assert.deepEqual(readHistory(null), []);
  assert.deepEqual(readHistory(fakeStorage('["//evil.example","https://x.example/a","/a"]')), ['/a']);
  assert.deepEqual(readScroll(fakeStorage('{"/a":120,"/b":"x","/c":-4}')), { '/a': 120 });
  assert.deepEqual(readScroll(fakeStorage('[1,2]')), {});
  assert.deepEqual(readScroll(fakeStorage('nope')), {});
  const broken = { getItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(readHistory(broken), []);
  assert.deepEqual(readScroll(broken), {});
});

test('writeHistory and writeScroll round-trip', () => {
  const h = fakeStorage();
  writeHistory(h, ['/crm', '/crm/leads?q=a']);
  assert.deepEqual(readHistory(h), ['/crm', '/crm/leads?q=a']);
  const s = fakeStorage();
  writeScroll(s, { '/crm/leads?q=a': 640 });
  assert.deepEqual(readScroll(s), { '/crm/leads?q=a': 640 });
  writeHistory(null, ['/a']);
  const full = { setItem: () => { throw new Error('QuotaExceededError'); } };
  writeScroll(full, { '/a': 1 });
});
