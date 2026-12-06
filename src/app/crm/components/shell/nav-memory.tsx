// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  backIndex,
  backTarget,
  isReturn,
  readHistory,
  readScroll,
  visit,
  writeHistory,
  writeScroll,
} from '@/app/crm/lib/history';
import { listKey, listModule, readLists, type ListUrls } from '@/app/crm/lib/nav';

// How long a return keeps putting the scroll offset back while the page fills in.
const RESTORE_MS = 2500;

/** sessionStorage, or null where the browser blocks it. */
function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The address bar's URL in the router hooks' form: the path and the re-encoded query. */
function addressBar(): string {
  const query = new URLSearchParams(window.location.search).toString();
  return window.location.pathname + (query ? `?${query}` : '');
}

/** The in-app Back: the previous URL with its query, skipping create forms, else `fallback`. With `replace` the URL
 *  being left gives its place in the browser's history to the target instead of staying behind it. */
export function useNavHistory(): { back(fallback: string, options?: { replace?: boolean }): void } {
  const router = useRouter();
  return useMemo(
    () => ({
      back(fallback: string, options?: { replace?: boolean }) {
        const storage = session();
        const history = readHistory(storage);
        const target = backTarget(history, fallback);
        const i = backIndex(history);
        // The target becomes the entry before the last, so the visit pops back to it and NavMemory restores its scroll.
        if (i >= 0) writeHistory(storage, history.slice(0, i + 2));
        if (options?.replace) router.replace(target);
        else router.push(target);
      },
    }),
    [router],
  );
}

/**
 * Mounted once by the shell. On each URL change it records the in-app history, saves the scroll offset of the URL
 * being left and, on a return to the URL just left, puts that offset back. A module list URL is remembered for the
 * nav, which `onLists` receives.
 */
export function NavMemory({ onLists }: { onLists?: (lists: ListUrls) => void }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const url = pathname + (query ? `?${query}` : '');
  const current = useRef<string | null>(null);
  const offset = useRef(0);
  const report = useRef(onLists);
  useEffect(() => {
    report.current = onLists;
  });

  // The window's offset while the address bar still shows `current`: Next's scroll on a new page comes after the
  // address changed, so it can't overwrite the offset of the page being left.
  useEffect(() => {
    const onScroll = () => {
      if (addressBar() === current.current) offset.current = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const storage = session();
    const history = readHistory(storage);
    const returning = isReturn(history, url);
    const next = visit(history, url);
    writeHistory(storage, next);

    const scroll = readScroll(storage);
    const left = current.current;
    if (left && left !== url) scroll[left] = offset.current;
    for (const key of Object.keys(scroll)) if (!next.includes(key)) delete scroll[key];
    writeScroll(storage, scroll);
    current.current = url;
    offset.current = window.scrollY;

    const list = listModule(url);
    if (list) {
      try {
        storage?.setItem(listKey(list), url);
      } catch {
        // Storage full or blocked: the nav keeps the plain list path.
      }
    }
    report.current?.(readLists(storage));

    const target = returning ? scroll[url] : undefined;
    if (!target) return;
    // Unless the browser already put it back, keep trying each frame until the page is tall enough.
    const until = Date.now() + RESTORE_MS;
    let frame = requestAnimationFrame(function restore() {
      if (Math.abs(window.scrollY - target) <= 2) return;
      window.scrollTo({ top: target, behavior: 'instant' });
      if (Math.abs(window.scrollY - target) > 2 && Date.now() < until) frame = requestAnimationFrame(restore);
    });
    return () => cancelAnimationFrame(frame);
  }, [url]);

  return null;
}
