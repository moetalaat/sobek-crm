// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { startTransition, useEffect, useMemo, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { ModuleKey } from '@/lib/crmTypes';
import { listStateToParams, patchListState } from '@/app/crm/lib/list-state';
import type { ListState } from '@/app/crm/lib/list-state';

/** The page size every list uses when its URL names none (`crm_per`, a year). */
function rememberSize(size: number) {
  document.cookie = `crm_per=${size}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Changes a list's state by replacing its URL; the server page reads it back. A change to the search, filters,
 * system filters, size or tab starts again at page 1. A new size is also remembered for every list.
 */
export function useListUrl(module: ModuleKey, state: ListState, defaultSize: number): { set(patch: Partial<ListState>): void } {
  const router = useRouter();
  const pathname = usePathname();
  // Changes made before the server answered build on each other, not on the state the page last rendered.
  const pending = useRef<ListState | null>(null);
  useEffect(() => {
    pending.current = null;
  }, [state]);

  return useMemo(
    () => ({
      set(patch: Partial<ListState>) {
        const next = patchListState(module, pending.current ?? state, patch);
        pending.current = next;
        let size = defaultSize;
        if (patch.size !== undefined) {
          rememberSize(patch.size);
          // The cookie now holds the new size, so the URL can leave it out.
          size = patch.size;
        }
        const query = listStateToParams(next, size).toString();
        startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
      },
    }),
    [module, state, defaultSize, router, pathname],
  );
}
