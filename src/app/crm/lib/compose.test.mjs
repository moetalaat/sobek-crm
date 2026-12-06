// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composePrefill, composeValues, savedText } from './compose.ts';

test('composePrefill relates the message and adds email and offer when the record has them', () => {
  assert.deepEqual(composePrefill({ id: 5, module: 'leads', name: 'Ann', data: { email: 'a@b.co', offer: 'New site' } }), {
    related: 5,
    channel: 'Email',
    to: 'a@b.co',
    subject: 'New site',
  });
  assert.deepEqual(composePrefill({ id: 6, module: 'accounts', name: 'Acme', data: {} }), { related: 6 });
});

test('a new message starts as a Draft unless the prefill says otherwise', () => {
  assert.deepEqual(composeValues({ related: 5 }), { related: 5, status: 'Draft' });
  assert.equal(composeValues({ status: null }).status, 'Draft');
  assert.equal(composeValues({ status: 'Ready' }).status, 'Ready');
});

test('the toast after a save follows the status', () => {
  assert.equal(savedText('Sent'), 'Message saved');
  assert.equal(savedText('Draft'), 'Draft saved');
  assert.equal(savedText(null), 'Draft saved');
});
