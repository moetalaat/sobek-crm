// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginMessage } from './login-message.ts';

test('loginMessage', () => {
  assert.equal(loginMessage(undefined, undefined), null);
  assert.equal(loginMessage('1', undefined), 'Wrong password');
  assert.equal(loginMessage('1', '61'), 'Too many attempts. Try again in 2 min.');
  assert.equal(loginMessage('1', '0'), 'Wrong password');
  assert.equal(loginMessage('1', 'abc'), 'Wrong password');
  assert.equal(loginMessage(undefined, '61'), null);
});
