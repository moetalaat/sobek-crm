// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { ModuleKey } from '@/lib/crmTypes';
import { Layout } from '@/components/layouts/crm/components/layout';
import {
  LayoutProvider,
  useLayout,
} from '@/components/layouts/crm/components/layout-context';
import { MAIN_NAV } from '@/app/crm/config/app.config';
import type { ProviderInfo } from '@/app/crm/lib/chat-state';
import { withCounts, withLists, type ListUrls } from '@/app/crm/lib/nav';
import { HeaderChat } from '@/app/crm/components/chat/header-chat';
import { RecordSheetProvider } from '@/app/crm/components/sheet/record-sheet-provider';
import { HeaderNew } from './header-new';
import { HeaderSearch } from './header-search';
import { NavMemory } from './nav-memory';
import { NicheProvider } from './niche-menu';
import { useShortcut } from './use-shortcut';

/** Ctrl/Cmd+B toggles the sidebar (the nav sheet below 1024 px, where the frame has no sidebar); a new page closes the sheet. */
function ShellKeys() {
  const { sidebarCollapse, setSidebarCollapse, mobileNavOpen, setMobileNavOpen } = useLayout();
  const pathname = usePathname();

  useShortcut(
    'b',
    () => {
      if (window.innerWidth >= 1024) setSidebarCollapse(!sidebarCollapse);
      else setMobileNavOpen(!mobileNavOpen);
    },
    { meta: true, whileTyping: true },
  );

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, setMobileNavOpen]);

  return null;
}

/**
 * The CRM frame with Sobek's nav, its counts and niche scope, the header actions, the record sheet (new, edit and
 * compose, for the header and the pages alike), and the history for Back.
 * `providers`, `provider` and `ready` are the assistant's, for the chat sheet.
 */
export function CrmShell({
  niche,
  niches,
  counts,
  providers,
  provider,
  ready,
  children,
}: {
  niche: string | null;
  niches: string[];
  counts: Partial<Record<ModuleKey, number>>;
  providers: ProviderInfo[];
  provider: string;
  ready: boolean;
  children: ReactNode;
}) {
  // Each module's last list URL, known after mount (sessionStorage), so the nav opens the list as it was left.
  const [lists, setLists] = useState<ListUrls>({});
  const nav = useMemo(() => withLists(withCounts(MAIN_NAV, counts), lists), [counts, lists]);
  // Search, New and Chat, in that order.
  const actions = (
    <>
      <HeaderSearch />
      <HeaderNew />
      <HeaderChat providers={providers} provider={provider} ready={ready} />
    </>
  );

  return (
    <NicheProvider niche={niche} niches={niches}>
      <RecordSheetProvider>
        <LayoutProvider sidebarNavItems={nav} headerActions={actions}>
          <NavMemory onLists={setLists} />
          <ShellKeys />
          <Layout>{children}</Layout>
        </LayoutProvider>
      </RecordSheetProvider>
    </NicheProvider>
  );
}
