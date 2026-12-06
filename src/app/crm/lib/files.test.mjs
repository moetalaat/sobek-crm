// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileKind, fileMeta, FILE_ICONS, MAX_FILE, oversize } from './files.ts';

test('fileKind by mime, then by extension (C11)', () => {
  assert.equal(fileKind({ kind: 'link', name: 'x', url: 'https://a.co' }), 'link');
  assert.equal(fileKind({ kind: 'file', name: 'Report.PDF', mime: 'application/pdf' }), 'pdf');
  assert.equal(fileKind({ kind: 'file', name: 'a.xlsx', mime: null }), 'sheet');
  assert.equal(fileKind({ kind: 'file', name: 'a.bin', mime: 'image/png' }), 'image');
  assert.equal(fileKind({ kind: 'file', name: 'a.png', mime: 'application/octet-stream' }), 'image');
  assert.equal(fileKind({ kind: 'file', name: 'a.csv', mime: 'text/csv' }), 'csv');
  assert.equal(fileKind({ kind: 'file', name: 'a.docx', mime: null }), 'doc');
  assert.equal(fileKind({ kind: 'file', name: 'a.pptx', mime: null }), 'slides');
  assert.equal(fileKind({ kind: 'file', name: 'a.zip', mime: 'application/zip' }), 'zip');
  assert.equal(fileKind({ kind: 'file', name: 'a.mp4', mime: null }), 'video');
  assert.equal(fileKind({ kind: 'file', name: 'noext', mime: null }), 'other');
  assert.equal(fileKind({ kind: 'file', name: 'a.html', mime: 'text/html' }), 'other');
});

test('FILE_ICONS', () => {
  assert.equal(FILE_ICONS.csv, '/media/file-types/excel.svg');
  assert.equal(FILE_ICONS.zip, '/media/file-types/iso.svg');
  assert.equal(FILE_ICONS.other, '/media/file-types/text.svg');
});

test('fileMeta: a link\'s host, else the size', () => {
  assert.equal(fileMeta({ kind: 'link', url: 'https://www.acme.co/x' }), 'acme.co');
  assert.equal(fileMeta({ kind: 'link', url: 'not a url' }), 'not a url');
  assert.equal(fileMeta({ kind: 'file', size: 512 }), '512 B');
  assert.equal(fileMeta({ kind: 'file', size: 2048 }), '2 KB');
  assert.equal(fileMeta({ kind: 'file', size: 3.4 * 1024 * 1024 }), '3.4 MB');
  assert.equal(fileMeta({ kind: 'file', size: null }), '');
});

test('oversize: only files above 25 MB, in order', () => {
  assert.equal(MAX_FILE, 25 * 1024 * 1024);
  const f = (name, size) => ({ name, size });
  const r = oversize([f('a', 1), f('big.bin', MAX_FILE + 1), f('edge', MAX_FILE)]);
  assert.deepEqual(r.ok.map((x) => x.name), ['a', 'edge']);
  assert.equal(r.message, 'big.bin is over 25 MB');
  assert.equal(oversize([f('a', 1)]).message, '');
  assert.equal(oversize([f('x', MAX_FILE + 1), f('y', MAX_FILE + 2)]).message, 'x is over 25 MB. y is over 25 MB');
});
