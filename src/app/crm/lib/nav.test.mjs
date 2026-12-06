// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_KEYS } from '@/lib/crmTypes';
import { MODULE_ICONS } from './module-icons.ts';
import { isActive, listModule, readLists, withCounts, withLists } from './nav.ts';
import { fakeStorage } from './test-helpers.mjs';

test('isActive: /crm exactly, the others exactly or by prefix + "/", query ignored', () => {
  assert.equal(isActive('/crm', '/crm'), true);
  assert.equal(isActive('/crm', '/crm/leads'), false);
  assert.equal(isActive('/crm/leads', '/crm/leads/12'), true);
  assert.equal(isActive('/crm/leads?v=New', '/crm/leads'), true);
  assert.equal(isActive('/crm/lead', '/crm/leads'), false);
});

test('withCounts shows a module count, and nothing at 0', () => {
  assert.equal(withCounts([{ id: 'leads', path: '/crm/leads' }], { leads: 3 })[0].badge, '3');
  assert.equal(withCounts([{ id: 'leads', path: '/crm/leads' }], { leads: 0 })[0].badge, undefined);
  const home = { id: 'home', path: '/crm' };
  assert.equal(withCounts([home], { leads: 3 })[0], home);
});

test('listModule knows a module list URL, with or without a query', () => {
  assert.equal(listModule('/crm/leads'), 'leads');
  assert.equal(listModule('/crm/deals?view=board&page=2'), 'deals');
  assert.equal(listModule('/crm/leads/4'), null);
  assert.equal(listModule('/crm/pipeline'), null);
  assert.equal(listModule('/crm'), null);
});

test('readLists keeps only a list URL of the same module', () => {
  assert.deepEqual(readLists(fakeStorage('/crm/leads?q=a')), { leads: '/crm/leads?q=a' });
  assert.deepEqual(readLists(fakeStorage('https://example.com/crm/leads')), {});
  assert.deepEqual(readLists(fakeStorage()), {});
  assert.deepEqual(readLists(null), {});
  const broken = { getItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(readLists(broken), {});
});

test('withLists points a module item at its remembered list URL', () => {
  const items = [{ id: 'home', path: '/crm' }, { id: 'leads', path: '/crm/leads' }, { id: 'deals', path: '/crm/deals' }];
  const out = withLists(items, { leads: '/crm/leads?q=a' });
  assert.deepEqual(out.map((i) => i.path), ['/crm', '/crm/leads?q=a', '/crm/deals']);
  assert.equal(items[1].path, '/crm/leads');
});

test('MODULE_ICONS has an icon for every module and loads in node', () => {
  for (const m of MODULE_KEYS) assert.ok(MODULE_ICONS[m], `no icon for ${m}`);
  assert.equal(Object.keys(MODULE_ICONS).length, MODULE_KEYS.length);
});
