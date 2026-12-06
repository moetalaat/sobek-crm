// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
process.env.TZ = 'America/New_York';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSend, checkReply, markSentPatch, sendLabel, waStateText } from './whatsapp.ts';

const ok = { loaded: true, blocked: null, linked: true, numberOk: true, offWhatsApp: false, checking: false, hasText: true, files: 0, wait: 0, uploading: false, sending: false, repeat: false };

test('canSend: every guard of the send dialog', () => {
  assert.equal(canSend(ok), true);
  for (const bad of [{ loaded: false }, { blocked: 'x' }, { linked: false }, { numberOk: false }, { offWhatsApp: true }, { checking: true }, { hasText: false }, { wait: 3 }, { uploading: true }])
    assert.equal(canSend({ ...ok, ...bad }), false, JSON.stringify(bad));
  assert.equal(canSend({ ...ok, hasText: false, files: 1 }), true);
  assert.equal(canSend({ ...ok, sending: true }), false);
});

test('sendLabel: Sending, Wait, Send anyway, Send', () => {
  assert.deepEqual([sendLabel({ ...ok, sending: true }), sendLabel({ ...ok, wait: 12 }), sendLabel({ ...ok, repeat: true }), sendLabel(ok)], ['Sending…', 'Wait 12 s', 'Send anyway', 'Send']);
});

test('waStateText', () => {
  assert.equal(waStateText({ status: 'unconfirmed', replied: false }), 'Not confirmed: check the phone');
  assert.equal(waStateText({ status: 'read', replied: true }), 'Replied');
  assert.deepEqual(['pending', 'sent', 'delivered', 'read', 'error'].map((status) => waStateText({ status, replied: false })), ['Sending', 'Sent', 'Delivered', 'Read', 'Not delivered']);
});

test('markSentPatch: the UTC day, not the local one', () => {
  assert.deepEqual(markSentPatch(new Date('2026-12-04T23:30:00-05:00')), { data: { status: 'Sent', sentOn: '2026-12-05' } });
});

test('checkReply: a failed check fails closed, an OK one is taken as it is', () => {
  const good = { number: { e164: '+61491570006', digits: '61491570006', display: '+61 491 570 006', country: 'AU' }, check: { exists: true }, last: { at: 1, status: 'sent', replied: false } };
  assert.deepEqual(checkReply({ ok: true, status: 200, body: good }), good);
  const closed = (r) => {
    const n = checkReply(r);
    assert.equal(typeof n.number.error, 'string');
    assert.equal(n.check, null);
    assert.equal(n.last, null);
    assert.equal(canSend({ ...ok, numberOk: !('error' in n.number), repeat: !!n.last }), false);
    return n;
  };
  assert.equal(closed({ ok: false, status: 500, body: null }).number.error, "Couldn't read the number (500)");
  assert.equal(closed({ ok: false, status: 400, body: { errors: ['to: Write the number with +'] } }).number.error, 'Write the number with +');
  assert.equal(closed({ ok: false, status: 0, body: null }).number.error, "Couldn't read the number (0)");
  closed({ ok: true, status: 200, body: null });
});
