// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldsOf } from '@/lib/crmTypes';
import { formDefaults, formSchema, requiredMessage, toPayload } from './form-values.ts';

test('formDefaults and toPayload round a record through the form', () => {
  const v = formDefaults('deals', { name: 'Big', amount: 1200, account: 9, closingDate: null });
  assert.deepEqual([v.name, v.amount, v.account, v.closingDate], ['Big', '1200', 9, '']);
  const p = toPayload('deals', { ...v, amount: '', stage: '' });
  assert.equal(p.amount, null);
  assert.equal(p.stage, null);
  assert.ok('nextStep' in p);
  assert.equal(toPayload('leads', { ...formDefaults('leads'), tags: ['Reviews', 'Slow site'] }).tags, 'Reviews, Slow site');
  assert.equal(toPayload('deals', { ...v, amount: '99.5' }).amount, 99.5);
});

test('formDefaults gives every field its empty value', () => {
  const v = formDefaults('leads');
  assert.deepEqual(Object.keys(v), fieldsOf('leads').map((f) => f.key));
  assert.deepEqual(v.tags, []);
  assert.equal(v.firstName, '');
  assert.equal(formDefaults('tasks').related, null);
  // Tags split with the suggested spelling; a lookup id given as text still counts.
  assert.deepEqual(formDefaults('leads', { tags: 'reviews, Bad photos' }).tags, ['Reviews', 'Bad photos']);
  assert.equal(formDefaults('tasks', { related: '12' }).related, 12);
});

test('toPayload sends every field key, null for empty', () => {
  const p = toPayload('leads', formDefaults('leads'));
  assert.deepEqual(Object.keys(p), fieldsOf('leads').map((f) => f.key));
  assert.ok(Object.values(p).every((x) => x === null));
  // A select set to None, a cleared lookup, no tags.
  const q = toPayload('tasks', { ...formDefaults('tasks'), status: null, related: null, subject: 'Call' });
  assert.equal(q.status, null);
  assert.equal(q.related, null);
  assert.equal(q.subject, 'Call');
  assert.equal(toPayload('leads', { ...formDefaults('leads'), tags: [] }).tags, null);
  assert.equal(toPayload('tasks', { ...formDefaults('tasks'), related: 7 }).related, 7);
  assert.equal(toPayload('accounts', { ...formDefaults('accounts'), employees: '12' }).employees, 12);
});

test('requiredMessage says "a" or "an"', () => {
  assert.equal(requiredMessage({ key: 'subject', label: 'Subject' }), 'Add a subject');
  assert.equal(requiredMessage({ key: 'name', label: 'Account Name' }), 'Add an account name');
  assert.equal(requiredMessage({ key: 'lastName', label: 'Last Name' }), 'Add a last name');
});

test('formSchema checks the required fields only', () => {
  assert.equal(formSchema('messages').safeParse({ ...formDefaults('messages'), subject: '' }).success, false);
  const blank = formSchema('messages').safeParse({ ...formDefaults('messages'), subject: '   ' });
  assert.equal(blank.success, false);
  assert.equal(blank.error.issues[0].message, 'Add a subject');
  assert.deepEqual(blank.error.issues[0].path, ['subject']);
  assert.equal(formSchema('messages').safeParse({ ...formDefaults('messages'), subject: 'Hi' }).success, true);
  // Leads have no required field.
  assert.equal(formSchema('leads').safeParse(formDefaults('leads')).success, true);
});
