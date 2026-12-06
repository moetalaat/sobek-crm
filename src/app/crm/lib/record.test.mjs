// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History, Lightbulb, Package, StickyNote } from 'lucide-react';
import { MODULE_ICONS } from './module-icons.ts';
import {
  PICKERS,
  cardFields,
  convertErrorText,
  emptyCount,
  identityName,
  identitySubtitle,
  panelSections,
  pickerFields,
  progress,
  recordHeading,
  recordTabs,
  takeDuplicates,
  timelineEntries,
} from './record.ts';
import { fakeStorage } from './test-helpers.mjs';

const rec = (module, data = {}, extra = {}) => ({ id: 1, module, name: '', data, createdAt: 1, updatedAt: 1, ...extra });
const emptyDetail = { record: rec('leads'), files: [], offering: null, notes: [], timeline: [], related: [], labels: {}, prev: null, next: null };

test('progress: the board field without its dead ends, the current step and its colour', () => {
  assert.deepEqual(progress('leads', 'Replied'), {
    steps: ['New', 'Pending offering', 'Ready to pitch', 'Contacted', 'Replied', 'Qualified'],
    index: 4,
    color: 'var(--s3)',
  });
  assert.equal(progress('leads', 'Not a fit'), null);
  assert.equal(progress('leads', 'Lost'), null);
  assert.equal(progress('deals', 'Closed lost'), null);
  assert.equal(progress('contacts', 'x'), null);
  assert.equal(progress('meetings', 'x'), null);
  assert.equal(progress('leads', ''), null);
  assert.equal(progress('leads', null), null);
  assert.equal(progress('leads', 'Nonsense'), null);
  assert.deepEqual(progress('deals', 'Closed won'), {
    steps: ['Qualification', 'Needs analysis', 'Proposal sent', 'Negotiation', 'Closed won'],
    index: 4,
    color: 'var(--good)',
  });
  assert.equal(progress('accounts', 'Other').steps.length, 5);
  assert.deepEqual(progress('messages', 'Draft').steps, ['Draft', 'Ready', 'Sent', 'Replied', 'No reply']);
  assert.equal(progress('offerings', 'Shelved').steps.length, 8);
});

test('PICKERS and pickerFields', () => {
  assert.deepEqual(PICKERS.leads, ['status', 'rating']);
  assert.deepEqual(PICKERS.accounts, ['type']);
  assert.deepEqual(PICKERS.deals, ['stage']);
  for (const m of ['tasks', 'calls', 'offerings', 'messages']) assert.deepEqual(PICKERS[m], ['status']);
  assert.equal(PICKERS.contacts, undefined);
  assert.equal(PICKERS.meetings, undefined);
  assert.deepEqual(pickerFields('leads').map((f) => f.label), ['Lead Status', 'Rating']);
  assert.deepEqual(pickerFields('contacts'), []);
});

test('recordHeading and identityName', () => {
  assert.equal(recordHeading({ module: 'leads', name: 'Ann Lee', data: { company: 'Acme' } }), 'Acme');
  assert.equal(recordHeading({ module: 'leads', name: 'Ann Lee', data: {} }), 'Ann Lee');
  assert.equal(recordHeading({ module: 'leads', name: '', data: {} }), 'Untitled lead');
  assert.equal(recordHeading({ module: 'deals', name: 'Big deal', data: { company: 'Acme' } }), 'Big deal');
  assert.equal(identityName({ module: 'tasks', name: '', data: {} }), 'Untitled task');
  assert.equal(identityName({ module: 'leads', name: 'Ann Lee', data: { company: 'Acme' } }), 'Ann Lee');
  assert.equal(identityName({ module: 'leads', name: '', data: { company: 'Acme' } }), 'Acme');
  assert.equal(identityName({ module: 'leads', name: '', data: { firstName: 'Ann', lastName: 'Lee' } }), 'Ann Lee');
  assert.equal(identityName({ module: 'contacts', name: '  ', data: {} }), 'Untitled contact');
});

test('identitySubtitle: a lead with a company reads title · city · niche, the rest as subtitle()', () => {
  const withCompany = rec('leads', { title: 'Owner', company: 'Acme', city: 'Cairo', industry: 'Dental' }, { name: 'Ann Lee' });
  assert.equal(identitySubtitle(withCompany, {}), 'Owner · Cairo · Dental');
  assert.equal(identitySubtitle(rec('leads', { company: 'Acme' }, { name: 'Ann Lee' }), {}), '');
  assert.equal(identitySubtitle(rec('leads', { industry: 'Dental', city: 'Cairo' }, { name: 'Ann Lee' }), {}), 'Dental · Cairo');
  assert.equal(identitySubtitle(rec('contacts', { title: 'CEO', account: 7 }), { 7: { name: 'Acme', module: 'accounts' } }), 'CEO at Acme');
  assert.equal(identitySubtitle(rec('tasks', { related: 7 }), { 7: { name: 'Acme', module: 'accounts' } }), 'Acme');
});

test('recordTabs: the tab list per module (C8)', () => {
  const keys = (m) => recordTabs(m, emptyDetail).map((t) => t.key);
  const person = ['overview', 'intel', 'offering', 'activities', 'messages', 'notes', 'timeline'];
  assert.deepEqual(keys('leads'), person);
  assert.deepEqual(keys('contacts'), person);
  assert.deepEqual(keys('accounts'), person);
  assert.deepEqual(keys('deals'), ['overview', 'offering', 'activities', 'messages', 'notes', 'timeline']);
  assert.deepEqual(keys('offerings'), ['overview', 'files', 'notes', 'timeline']);
  assert.deepEqual(keys('messages'), ['overview', 'notes', 'timeline']);
  for (const m of ['tasks', 'meetings', 'calls']) assert.deepEqual(keys(m), ['overview', 'timeline']);
  assert.deepEqual(
    recordTabs('leads', emptyDetail).map((t) => t.label),
    ['Overview', 'Intel', 'Offering', 'Activities', 'Messages', 'Notes', 'Timeline'],
  );
  assert.ok(recordTabs('leads', emptyDetail).every((t) => t.count === 0));
});

test('recordTabs: the counts (C8)', () => {
  const file = (id) => ({ id, recordId: 1, kind: 'file', name: 'a.pdf', url: null, mime: 'application/pdf', size: 3, createdAt: 1 });
  const note = (id, kind) => ({ id, recordId: 1, kind, body: 'x', source: null, createdAt: 1 });
  const d = {
    ...emptyDetail,
    files: [file(1), file(2)],
    notes: [note(1, 'note'), note(2, 'finding'), note(3, 'note')],
    related: [rec('offerings'), rec('tasks'), rec('meetings'), rec('calls'), rec('messages'), rec('messages'), rec('contacts')],
  };
  const counts = (m) => Object.fromEntries(recordTabs(m, d).map((t) => [t.key, t.count]));
  assert.deepEqual(counts('leads'), { overview: 0, intel: 0, offering: 3, activities: 3, messages: 2, notes: 2, timeline: 0 });
  assert.deepEqual(counts('offerings'), { overview: 0, files: 2, notes: 2, timeline: 0 });
});

test('timelineEntries: the timeline and the related records, newest first (C18)', () => {
  const d = {
    ...emptyDetail,
    timeline: [{ id: 4, recordId: 1, text: 'Lead created', createdAt: 1000, actor: 'You', detail: null }],
    related: [rec('tasks', {}, { id: 9, name: 'Call Ann', createdAt: 2000 })],
  };
  const entries = timelineEntries(d);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((e) => e.text), ['Task added: Call Ann', 'Lead created']);
  assert.deepEqual(entries.map((e) => e.at), [2000, 1000]);
  assert.equal(entries[0].icon, MODULE_ICONS.tasks);
  assert.equal(entries[0].actor, null);
  assert.equal(entries[1].icon, History);
  assert.equal(entries[1].actor, 'You');
  assert.notEqual(entries[0].id, entries[1].id);

  const at = (text, createdAt) => ({ id: createdAt, recordId: 1, text, createdAt, actor: 'Assistant', detail: 'body' });
  const icons = timelineEntries({
    ...emptyDetail,
    timeline: [at('Finding added', 4), at('Note edited', 3), at('Offering link added: site', 2), at('Lead Status set to New', 1)],
  });
  assert.deepEqual(icons.map((e) => e.icon), [Lightbulb, StickyNote, Package, History]);
  assert.equal(icons[0].detail, 'body');
  assert.deepEqual(timelineEntries(emptyDetail), []);
});

test('cardFields, panelSections and emptyCount (C3)', () => {
  assert.deepEqual(cardFields('leads').map((f) => f.key), ['title', 'company', 'industry', 'email', 'phone', 'website', 'source']);
  assert.deepEqual(cardFields('tasks').map((f) => f.key), ['due', 'priority', 'related']);
  assert.deepEqual(panelSections('leads').map((s) => s.title), ['Online Presence', 'Social Activity', 'Address', 'Description']);
  assert.deepEqual(panelSections('messages'), []);
  assert.deepEqual(panelSections('tasks').map((s) => s.title), ['Description']);

  // A task: due, priority and related on the card; description on its panel.
  assert.equal(emptyCount(rec('tasks', { subject: 'x', status: 'Waiting' })), 4);
  assert.equal(emptyCount(rec('tasks', { subject: 'x', due: '2026-12-05', priority: 'High', related: 3, description: '' })), 1);
  assert.equal(emptyCount(rec('tasks', { due: '2026-12-05', priority: 'High', related: 3, description: 'y' })), 0);
});

test('takeDuplicates reads crm.dupes.<id> once and survives junk', () => {
  const dupes = [{ id: 3, name: 'Ann Lee', module: 'leads' }];
  const map = new Map([['crm.dupes.12', JSON.stringify(dupes)]]);
  const storage = { getItem: (k) => map.get(k) ?? null, removeItem: (k) => map.delete(k) };
  assert.deepEqual(takeDuplicates(storage, 11), []);
  assert.deepEqual(takeDuplicates(storage, 12), dupes);
  assert.equal(map.has('crm.dupes.12'), false);
  assert.deepEqual(takeDuplicates(storage, 12), []);
  assert.deepEqual(takeDuplicates(fakeStorage('{bad'), 12), []);
  assert.deepEqual(takeDuplicates(fakeStorage('{"id":3}'), 12), []);
  assert.deepEqual(
    takeDuplicates(fakeStorage(JSON.stringify([...dupes, { id: 'x', name: 'y', module: 'leads' }, { id: 4, name: 'z', module: 'nope' }])), 12),
    dupes,
  );
  assert.deepEqual(takeDuplicates(null, 12), []);
  const broken = { getItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
  assert.deepEqual(takeDuplicates(broken, 12), []);
});

test('convertErrorText names the field and says where a missing one goes', () => {
  assert.equal(convertErrorText(['lastName: required']), 'Last Name is required: add it to the lead first');
  assert.equal(convertErrorText(['source: "Nope" is not one of Google Maps']), 'Lead Source: "Nope" is not one of Google Maps');
  // An account field the contact doesn't have.
  assert.equal(convertErrorText(['employees: not a number']), 'Employees: not a number');
  // A deal field: its values come from the dialog, not the lead.
  assert.equal(convertErrorText(['stage: required']), 'Stage is required');
  assert.equal(convertErrorText(['closingDate: not a date']), 'Closing Date: not a date');
  assert.equal(convertErrorText(['amount: not a number']), 'Amount: not a number');
  // No key, or a key no module has: as errorList gives it.
  assert.equal(convertErrorText(['Not a lead']), 'Not a lead');
  assert.equal(convertErrorText(['zzz: required']), 'required');
  assert.equal(convertErrorText(['lastName: required', 'Not a lead']), 'Last Name is required: add it to the lead first. Not a lead');
  assert.equal(convertErrorText([]), '');
});
