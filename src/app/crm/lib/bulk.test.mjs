// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countLabel, defaultMassField, massFields } from './bulk.ts';

test('mass update fields are neither required nor textareas; the default is the first select', () => {
  assert.equal(massFields('deals').some((f) => f.key === 'name' || f.type === 'textarea'), false);
  assert.equal(defaultMassField('deals').key, 'stage');
  assert.equal(defaultMassField('leads').key, 'source');
  assert.equal(massFields('leads').some((f) => f.key === 'tags'), true);
  assert.equal(massFields('offerings').some((f) => f.key === 'title' || f.key === 'description'), false);
});

test('a module with no select defaults to its first field', () => {
  assert.deepEqual(massFields('meetings').map((f) => f.key), ['from', 'to', 'location', 'related']);
  assert.equal(defaultMassField('meetings').key, 'from');
});

test('counts read "1 lead", "2 leads"', () => {
  assert.equal(countLabel('leads', 1), '1 lead');
  assert.equal(countLabel('leads', 2), '2 leads');
  assert.equal(countLabel('offerings', 12), '12 offerings');
});
