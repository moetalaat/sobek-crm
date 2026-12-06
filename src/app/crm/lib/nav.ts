// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { MODULE_KEYS, isModule } from '@/lib/crmTypes';
import type { ModuleKey } from '@/lib/crmTypes';
import type { NavItem } from '@/app/crm/config/types';

/** The last list URL per module (sessionStorage `crm.list.<module>`), used by the nav. */
export type ListUrls = Partial<Record<ModuleKey, string>>;

export const listKey = (module: ModuleKey) => `crm.list.${module}`;

/** A nav item's path is the current page: `/crm` exactly, the others exactly or by prefix + "/". Its query is ignored. */
export function isActive(path: string, pathname: string): boolean {
  const base = path.split('?')[0];
  if (base === '/crm') return pathname === base;
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Module items show their record count; 0 shows nothing. */
export function withCounts(items: NavItem[], counts: Partial<Record<ModuleKey, number>>): NavItem[] {
  return items.map((item) => {
    if (!isModule(item.id) || !(item.id in counts)) return item;
    const n = counts[item.id];
    return { ...item, badge: n ? String(n) : undefined };
  });
}

/** The module whose list a URL shows: `/crm/<module>`, with any query. */
export function listModule(url: string): ModuleKey | null {
  const m = /^\/crm\/([^/]+)$/.exec(url.split('?')[0])?.[1];
  return m && isModule(m) ? m : null;
}

/** Each module's remembered list URL; anything that isn't that module's list is ignored. */
export function readLists(storage: Pick<Storage, 'getItem'> | null): ListUrls {
  const out: ListUrls = {};
  for (const m of MODULE_KEYS) {
    try {
      const url = storage?.getItem(listKey(m));
      if (url && listModule(url) === m) out[m] = url;
    } catch {
      // Storage blocked: the nav keeps its plain paths.
    }
  }
  return out;
}

/** Module items open their remembered list URL. */
export function withLists(items: NavItem[], lists: ListUrls): NavItem[] {
  return items.map((item) => {
    const url = isModule(item.id) ? lists[item.id] : undefined;
    return url ? { ...item, path: url } : item;
  });
}
