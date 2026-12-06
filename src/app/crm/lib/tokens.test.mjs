// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/globals.css', 'utf8');

function block(start) {
  const i = css.indexOf(start);
  assert.ok(i >= 0, `${start} block missing`);
  let depth = 0;
  for (let j = css.indexOf('{', i); j < css.length; j++) {
    if (css[j] === '{') depth++;
    if (css[j] === '}' && --depth === 0) return css.slice(i, j + 1);
  }
  throw new Error(`${start} block not closed`);
}

test('mono and option colours exist in light and dark', () => {
  const names = ['mono', 'mono-foreground', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 'good', 'bad'];
  for (const start of [':root {', '.dark {']) {
    const b = block(start);
    for (const n of names) assert.match(b, new RegExp(`--${n}:`), `${start} lacks --${n}`);
  }
});

test('the theme maps mono', () => {
  assert.match(css, /--color-mono:\s*var\(--mono\)/);
  assert.match(css, /--color-mono-foreground:\s*var\(--mono-foreground\)/);
});

test('success, warning and info stay undefined', () => {
  assert.doesNotMatch(css, /^\s*--(success|warning|info)\s*:/m);
});
