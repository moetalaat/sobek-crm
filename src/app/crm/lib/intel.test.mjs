// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSearches, rankText, scoreTone, searchList, visibilityValue } from './intel.ts';

test('scoreTone: good from 80, warn from 60 (50 for speed), bad below, none for null (D9)', () => {
  assert.deepEqual(
    [scoreTone(80), scoreTone(60), scoreTone(59), scoreTone(null), scoreTone(55, true)],
    ['good', 'warn', 'bad', 'none', 'warn'],
  );
  assert.deepEqual([scoreTone(49, true), scoreTone(50, true), scoreTone(79), scoreTone(0)], ['bad', 'warn', 'warn', 'bad']);
});

test('visibilityValue is at least 2, so a bar always shows (D9)', () => {
  assert.equal(visibilityValue(0), 2);
  assert.equal(visibilityValue(37), 37);
  assert.equal(visibilityValue(100), 100);
});

test('rankText: #n, Pending, or Not in top 20 (D9)', () => {
  assert.deepEqual([rankText(3, false), rankText(null, true), rankText(null, false)], ['#3', 'Pending', 'Not in top 20']);
  assert.equal(rankText(3, true), 'Pending');
  assert.equal(rankText(undefined, false), 'Not in top 20');
});

test('defaultSearches mirrors the server: city is the part before the first comma, all lowercase', () => {
  assert.deepEqual(defaultSearches('Dentist', 'Cairo, Egypt'), ['dentist cairo', 'best dentist in cairo', 'dentist near me']);
});

test('searchList: one per line, trimmed, blank lines and repeats dropped', () => {
  assert.deepEqual(searchList(' a \n\n  b\n   \n'), ['a', 'b']);
  assert.deepEqual(searchList(''), []);
  // A repeat counts after trimming; the first one keeps its place.
  assert.deepEqual(searchList('b\n a\nb \na\nc'), ['b', 'a', 'c']);
});
