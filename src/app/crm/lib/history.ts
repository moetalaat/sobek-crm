// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// The in-app URL history (path + query, oldest first) for Back, and the scroll offset per URL for coming back.
// Both live in sessionStorage: `crm.history` and `crm.scroll`.

export const HISTORY_KEY = 'crm.history';
export const SCROLL_KEY = 'crm.scroll';
const MAX = 50;

type Reader = Pick<Storage, 'getItem'> | null;
type Writer = Pick<Storage, 'setItem'> | null;

const pathOf = (url: string) => url.split('?')[0];
const isCreateForm = (url: string) => /\/new$/.test(pathOf(url));

/** The history after visiting `url`: the last URL changes nothing, the one before it is a return (pop),
 *  the same path replaces the last entry (a list's query changed), anything else is pushed. */
export function visit(history: string[], url: string): string[] {
  const n = history.length;
  let next: string[];
  if (history[n - 1] === url) next = history;
  else if (n >= 2 && history[n - 2] === url) next = history.slice(0, -1);
  else if (n && pathOf(history[n - 1]) === pathOf(url)) next = [...history.slice(0, -1), url];
  else next = [...history, url];
  return next.slice(-MAX);
}

/** The index Back goes to: the entry before the last, skipping create forms; -1 when there is none. */
export function backIndex(history: string[]): number {
  let i = history.length - 2;
  while (i >= 0 && isCreateForm(history[i])) i--;
  return i;
}

export function backTarget(history: string[], fallback: string): string {
  const i = backIndex(history);
  return i >= 0 ? history[i] : fallback;
}

/** Going to `url` returns to the page just left. */
export function isReturn(history: string[], url: string): boolean {
  return history.length >= 2 && history[history.length - 2] === url;
}

function readJson(storage: Reader, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: Writer, key: string, value: unknown) {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: Back falls back to the module list.
  }
}

/** In-app URLs only; junk reads as an empty history. */
export function readHistory(storage: Reader): string[] {
  const v = readJson(storage, HISTORY_KEY);
  return Array.isArray(v) ? v.filter((u): u is string => typeof u === 'string' && u.startsWith('/') && !u.startsWith('//')) : [];
}

export function writeHistory(storage: Writer, history: string[]) {
  writeJson(storage, HISTORY_KEY, history);
}

/** URL -> window scroll offset in px. */
export function readScroll(storage: Reader): Record<string, number> {
  const v = readJson(storage, SCROLL_KEY);
  const out: Record<string, number> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [url, y] of Object.entries(v)) if (typeof y === 'number' && Number.isFinite(y) && y >= 0) out[url] = y;
  }
  return out;
}

export function writeScroll(storage: Writer, scroll: Record<string, number>) {
  writeJson(storage, SCROLL_KEY, scroll);
}
