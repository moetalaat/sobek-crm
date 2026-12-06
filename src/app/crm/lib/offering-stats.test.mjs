// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offeringStats } from './offering-stats.ts';

const O = (status, type, industry) => ({ id: 1, module: 'offerings', name: 'o', data: { status, type, industry }, createdAt: 1, updatedAt: 1 });
const SAMPLE = [O('Sent', 'Site', 'Dental'), O('No answer', 'Site', 'Dental'), O('Replied', 'Report', null), O('Approved', ' Site ', 'Dental'), O('Rejected', 'Site', 'Dental'), O('Draft', null, null)];

test('sent, answer rate, approval rate and the breakdown by type', () => {
  const st = offeringStats(SAMPLE);
  assert.deepEqual([st.sent, st.answerRate, st.approvalRate], [5, '60%', '20%']);
  assert.deepEqual(st.byType.map((r) => [r.key, r.made, r.sent]), [['Site', 4, 4], ['Report', 1, 1], ['None', 1, 0]]);
  assert.equal(offeringStats([O('Draft')]).answerRate, '–');
});

test('every count, a full row and the breakdown by niche', () => {
  const st = offeringStats(SAMPLE);
  assert.deepEqual([st.noAnswer, st.replied, st.approved, st.rejected], [1, 1, 1, 1]);
  assert.deepEqual(st.byType[0], { key: 'Site', made: 4, sent: 4, noAnswer: 1, replied: 0, approved: 1, rejected: 1, answerRate: '50%', approvalRate: '25%' });
  assert.deepEqual([st.byType[2].answerRate, st.byType[2].approvalRate], ['–', '–']);
  assert.deepEqual(st.byNiche.map((r) => [r.key, r.made, r.sent, r.replied]), [['Dental', 4, 4, 0], ['None', 2, 1, 1]]);
});

test('rates round; Ready and Shelved count only in Made; keys are case-sensitive; ties go to Made', () => {
  const st = offeringStats([O('Replied', 'a'), O('Approved', 'a'), O('No answer', 'a'), O('Ready', 'A'), O('Shelved', 'A'), O('Sent', 'A')]);
  assert.deepEqual([st.sent, st.answerRate, st.approvalRate], [4, '50%', '25%']);
  assert.deepEqual(st.byType.map((r) => [r.key, r.made, r.sent, r.answerRate]), [['a', 3, 3, '67%'], ['A', 3, 1, '0%']]);
  const tie = offeringStats([O('Sent', 'x'), O('Sent', 'y'), O('Draft', 'y')]);
  assert.deepEqual(tie.byType.map((r) => r.key), ['y', 'x']);
  const none = offeringStats([]);
  assert.deepEqual([none.sent, none.answerRate, none.approvalRate, none.byType, none.byNiche], [0, '–', '–', [], []]);
});
