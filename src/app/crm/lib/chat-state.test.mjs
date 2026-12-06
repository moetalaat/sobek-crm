// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFrame, providerChoices, providerSlot } from './chat-state.ts';

const chat = { id: 4, title: 'Say hi', provider: 'openai', model: 'gpt-old', updatedAt: 1 };

test('applyFrame builds the live reply: text extends the last text part, a tool adds a part, an error is kept', () => {
  let s = { chat: null, items: [], live: [], error: null };
  s = applyFrame(s, { type: 'text', text: 'He' });
  s = applyFrame(s, { type: 'text', text: 'llo' });
  assert.deepEqual(s.live, [{ kind: 'text', text: 'Hello' }]);
  s = applyFrame(s, { type: 'tool', name: 'web_search' });
  s = applyFrame(s, { type: 'text', text: '!' });
  assert.deepEqual(s.live.map((p) => p.kind), ['text', 'tool', 'text']);
  assert.deepEqual(s.live[1], { kind: 'tool', name: 'web_search' });
  assert.equal(applyFrame(s, { type: 'error', message: 'Stopped' }).error, 'Stopped');
});

test('applyFrame: chat sets the chat, done changes nothing, text with no live reply starts one', () => {
  const s = { chat: null, items: [{ role: 'user', text: 'Say hi' }], live: null, error: null };
  assert.equal(applyFrame(s, { type: 'chat', chat }).chat, chat);
  assert.equal(applyFrame(s, { type: 'done' }), s);
  assert.deepEqual(applyFrame(s, { type: 'text', text: 'Hi' }).live, [{ kind: 'text', text: 'Hi' }]);
});

test('applyFrame never changes the state it is given', () => {
  const live = Object.freeze([Object.freeze({ kind: 'text', text: 'He' })]);
  const s = Object.freeze({ chat: null, items: Object.freeze([]), live, error: null });
  const next = applyFrame(s, { type: 'text', text: 'llo' });
  assert.deepEqual(next.live, [{ kind: 'text', text: 'Hello' }]);
  assert.deepEqual(s.live, [{ kind: 'text', text: 'He' }]);
  applyFrame(s, { type: 'tool', name: 'crm_find' });
  applyFrame(s, { type: 'error', message: 'x' });
  applyFrame(s, { type: 'chat', chat });
});

const P = (id, keyed) => ({ id, name: id, mark: `/brands/${id}.svg`, mono: false, env: `${id.toUpperCase()}_API_KEY`, keysUrl: '', keyed, model: `${id}-model` });

test('providerChoices lists the providers with a key', () => {
  const providers = [P('anthropic', true), P('openai', false), P('google', true)];
  assert.deepEqual(providerChoices(providers, null).map((p) => p.id), ['anthropic', 'google']);
  assert.deepEqual(providerChoices([P('anthropic', false)], null), []);
});

test("providerChoices adds the chat's own provider, showing the chat's model", () => {
  const providers = [P('anthropic', true), P('openai', false), P('google', true)];
  const list = providerChoices(providers, chat);
  assert.deepEqual(list.map((p) => [p.id, p.model]), [['anthropic', 'anthropic-model'], ['openai', 'gpt-old'], ['google', 'google-model']]);
  assert.equal(providerChoices(providers, { ...chat, model: '' })[1].model, 'openai-model');
});

test("providerSlot: no key at all shows nothing, even for a remembered chat's own provider", () => {
  const none = [P('anthropic', false), P('openai', false)];
  assert.equal(providerSlot(none, null), null);
  assert.equal(providerSlot(none, chat), null);
  assert.equal(providerSlot(none, { ...chat, provider: 'anthropic' }), null);
});

test('providerSlot: one key is a static line; more choices (a second key, or the chat on another) are the picker', () => {
  const one = [P('anthropic', true), P('openai', false)];
  assert.deepEqual(providerSlot(one, null), { line: one[0] });
  assert.deepEqual(providerSlot(one, { ...chat, provider: 'anthropic', model: 'claude-old' }), { line: { ...one[0], model: 'claude-old' } });
  assert.deepEqual(providerSlot(one, chat).picker.map((p) => [p.id, p.keyed]), [['anthropic', true], ['openai', false]]);
  const two = [P('anthropic', true), P('openai', false), P('deepseek', true)];
  assert.deepEqual(providerSlot(two, null).picker.map((p) => p.id), ['anthropic', 'deepseek']);
});
