// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_TABS, tabFromQuery } from './settings-tabs.ts';

test('tabFromQuery: an absent or unknown tab is connect', () => {
  assert.deepEqual([tabFromQuery(undefined), tabFromQuery('pitch'), tabFromQuery('nope')], ['connect', 'pitch', 'connect']);
  assert.equal(tabFromQuery(''), 'connect');
});

test('SETTINGS_TABS: the six tabs in order', () => {
  assert.deepEqual(SETTINGS_TABS.map((t) => t.label), ['Connect', 'Profile', 'Playbook', 'Pitch rules', 'Assistant', 'Brand']);
  assert.deepEqual(SETTINGS_TABS.map((t) => t.key), ['connect', 'profile', 'playbook', 'pitch', 'assistant', 'brand']);
});
