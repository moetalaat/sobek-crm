// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFrames } from './sse.ts';
import { all, stream } from './test-helpers.mjs';

function bytes(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(c);
      controller.close();
    },
  });
}

test('readFrames joins a frame split across chunks, skips junk and ends with the stream (no done)', async () => {
  // a frame split across two chunks, a junk line, and no trailing 'done'
  const body = stream(['data: {"type":"text","te', 'xt":"Hi"}\n\ndata: oops\n\ndata: {"type":"tool","name":"crm_find"}\n\n']);
  assert.deepEqual(await all(readFrames(body)), [{ type: 'text', text: 'Hi' }, { type: 'tool', name: 'crm_find' }]);
});

test('readFrames reads every kind of frame', async () => {
  const chat = { id: 4, title: 'Say hi', provider: 'anthropic', model: 'claude-opus-5-5', updatedAt: 1 };
  const body = stream([
    `data: ${JSON.stringify({ type: 'chat', chat })}\n\n`,
    'data: {"type":"text","text":"Hello"}\n\n',
    'data: {"type":"error","message":"Stopped"}\n\n',
    'data: {"type":"done"}\n\n',
  ]);
  assert.deepEqual(await all(readFrames(body)), [
    { type: 'chat', chat },
    { type: 'text', text: 'Hello' },
    { type: 'error', message: 'Stopped' },
    { type: 'done' },
  ]);
});

test('readFrames skips JSON that is not a frame, and events without data', async () => {
  const body = stream([
    'data: 42\n\n',
    'data: {"type":"nope"}\n\n',
    'data: {"type":"text"}\n\n',
    'data: {"type":"chat","chat":null}\n\n',
    ': a comment\n\n',
    'event: ping\n\n',
    'data: {"type":"done"}\n\n',
  ]);
  assert.deepEqual(await all(readFrames(body)), [{ type: 'done' }]);
});

test('readFrames drops a frame the stream cut short', async () => {
  const body = stream(['data: {"type":"text","text":"Hi"}\n\n', 'data: {"type":"text","text":"Hel']);
  assert.deepEqual(await all(readFrames(body)), [{ type: 'text', text: 'Hi' }]);
});

test('readFrames keeps a character whose bytes are split across chunks', async () => {
  const raw = new TextEncoder().encode('data: {"type":"text","text":"مرحبا"}\n\n');
  const cut = raw.indexOf(0xd8, 30) + 1; // between the two bytes of the second letter
  const body = bytes([raw.slice(0, cut), raw.slice(cut)]);
  assert.deepEqual(await all(readFrames(body)), [{ type: 'text', text: 'مرحبا' }]);
});

test('readFrames accepts CRLF line breaks', async () => {
  const body = stream(['data: {"type":"tool","name":"web_search"}\r\n\r\ndata: {"type":"done"}\r\n\r\n']);
  assert.deepEqual(await all(readFrames(body)), [{ type: 'tool', name: 'web_search' }, { type: 'done' }]);
});
