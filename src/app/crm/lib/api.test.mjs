// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorList, errorText, fieldErrors, jsonFetch } from './api.ts';

test('errorText strips the key prefix or falls back', () => {
  assert.equal(errorText(['status: Add an offering first'], 'x'), 'Add an offering first');
  assert.equal(errorText(['Empty note or no such record'], 'x'), 'Empty note or no such record');
  assert.equal(errorText([], "Couldn't save"), "Couldn't save");
  assert.equal(errorText(undefined, 'f'), 'f');
});

test('errorList joins all messages', () => {
  assert.equal(errorList(['lastName: required', 'email: not an email']), 'required. not an email');
  assert.equal(errorList(undefined), '');
});

test('fieldErrors keeps key: message items only', () => {
  assert.deepEqual(fieldErrors(['lastName: required', 'Oops']), { lastName: 'required' });
  assert.deepEqual(fieldErrors(null), {});
});

test('jsonFetch reads a refusal', async () => {
  const real = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = init;
    return new Response(JSON.stringify({ errors: ['x: y'] }), { status: 400 });
  };
  try {
    const r = await jsonFetch('/api/x', { method: 'POST', json: { a: 1 } });
    assert.equal(r.ok, false);
    assert.equal(r.status, 400);
    assert.deepEqual(r.errors, ['x: y']);
    assert.equal(seen.body, '{"a":1}');
    assert.equal(new Headers(seen.headers).get('content-type'), 'application/json');
  } finally {
    globalThis.fetch = real;
  }
});

test('jsonFetch survives a network failure and a non-JSON body', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      throw new TypeError('offline');
    };
    assert.deepEqual(await jsonFetch('/api/x'), { ok: false, status: 0, data: null, errors: [] });
    globalThis.fetch = async () => new Response('<html>', { status: 502 });
    const r = await jsonFetch('/api/x');
    assert.deepEqual(r, { ok: false, status: 502, data: null, errors: [] });
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'a' }), { status: 200 });
    const ok = await jsonFetch('/api/x');
    assert.deepEqual(ok, { ok: true, status: 200, data: { id: 'a' }, errors: [] });
  } finally {
    globalThis.fetch = real;
  }
});
