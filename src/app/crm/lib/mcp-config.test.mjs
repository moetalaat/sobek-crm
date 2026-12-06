// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MCP_CLIENTS, connectionClient, isLocalBase, maskSecret, mcpSnippet, slugFor, usableToken } from './mcp-config.ts';

test('slugFor: lowercase, runs of non-alphanumerics become a dash, edges trimmed, fallback crm', () => {
  assert.deepEqual([slugFor('Sobek'), slugFor('Prime Link CRM!'), slugFor('***')], ['sobek', 'prime-link-crm', 'crm']);
});

test('isLocalBase: plain http on 127.0.0.1, localhost or [::1]', () => {
  assert.deepEqual(
    [isLocalBase('http://127.0.0.1:3000'), isLocalBase('http://localhost'), isLocalBase('https://crm.example.com')],
    [true, true, false],
  );
  assert.deepEqual([isLocalBase('http://[::1]:3000'), isLocalBase('https://localhost')], [true, false]);
});

test('usableToken: 32 characters or more, else null', () => {
  assert.deepEqual([usableToken('short'), usableToken('t'.repeat(32)), usableToken(undefined)], [null, 't'.repeat(32), null]);
});

test('mcpSnippet: the config text per client, JSON with a 2-space indent', () => {
  const url = 'https://crm.example.com/api/mcp/' + 't'.repeat(32);
  const o = { url, slug: 'sobek' };
  assert.equal(mcpSnippet('claudecode', o), `claude mcp add --transport http sobek ${url}`);
  assert.equal(mcpSnippet('cursor', o), JSON.stringify({ mcpServers: { sobek: { url } } }, null, 2));
  assert.equal(mcpSnippet('vscode', o), JSON.stringify({ servers: { sobek: { type: 'http', url } } }, null, 2));
  assert.equal(mcpSnippet('windsurf', o), JSON.stringify({ mcpServers: { sobek: { serverUrl: url } } }, null, 2));
  assert.equal(mcpSnippet('gemini', o), JSON.stringify({ mcpServers: { sobek: { httpUrl: url } } }, null, 2));
  assert.equal(mcpSnippet('other', o), url);
});

test('maskSecret: every occurrence becomes 24 dots', () => {
  const url = 'https://crm.example.com/api/mcp/' + 't'.repeat(32);
  assert.equal(maskSecret(`a ${url}`, 't'.repeat(32)), `a https://crm.example.com/api/mcp/${'•'.repeat(24)}`);
  assert.equal(maskSecret(`${'x'.repeat(40)} ${'x'.repeat(40)}`, 'x'.repeat(40)), `${'•'.repeat(24)} ${'•'.repeat(24)}`);
  assert.equal(maskSecret('nothing', ''), 'nothing');
});

test('MCP_CLIENTS: the eight clients in order, the two hosted ones use OAuth', () => {
  assert.deepEqual(
    MCP_CLIENTS.map((c) => [c.id, c.oauth]),
    [['claude', true], ['chatgpt', true], ['claudecode', false], ['cursor', false], ['vscode', false], ['windsurf', false], ['gemini', false], ['other', false]],
  );
  assert.deepEqual(MCP_CLIENTS.filter((c) => c.mono).map((c) => c.id), ['chatgpt', 'cursor', 'windsurf', 'other']);
});

test('connectionClient: a connected app takes the mark matched on its name', () => {
  const id = (n) => connectionClient(n).id;
  assert.deepEqual(
    ['Claude', 'Claude Code', 'ChatGPT', 'OpenAI Codex', 'Cursor', 'Visual Studio Code', 'Copilot', 'Zed'].map(id),
    ['claude', 'claude', 'chatgpt', 'chatgpt', 'cursor', 'vscode', 'vscode', 'other'],
  );
});
