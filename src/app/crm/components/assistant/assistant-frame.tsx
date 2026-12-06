// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Fragment, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Chat } from '@/lib/agent/assistant';
import { DefaultLayout } from '@/components/layouts/ai';
import { notify } from '@/app/crm/components/common/notify';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import type { ProviderInfo } from '@/app/crm/lib/chat-state';
import { chatRows, parsePins, pinsSnapshot, subscribePins } from '@/app/crm/lib/pins';

/**
 * The Assistant page's frame (the AI layout): the chat list in its sidebar, pins from this browser, delete with a
 * confirm. `now` and `tz` come from the server, so the times in the list are the same on both sides of hydration.
 */
export function AssistantFrame({
  chats,
  providers,
  now,
  tz,
  children,
}: {
  chats: Chat[];
  providers: ProviderInfo[];
  now: number;
  tz: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const open = useSearchParams().get('chat');
  const { confirm, dialog } = useConfirm();
  // The pins are read after mount (the server has none), and again when they change here or in another tab.
  const raw = useSyncExternalStore(subscribePins, pinsSnapshot, () => null);
  const pins = useMemo(() => parsePins(raw), [raw]);
  // A single-colour mark is flagged for the dark theme, which turns it light.
  const marks = useMemo(
    () => Object.fromEntries(providers.map((p) => [p.id, p.mono ? `${p.mark}#mono` : p.mark])),
    [providers],
  );
  const rows = useMemo(() => chatRows(chats, pins, marks, now, tz), [chats, pins, marks, now, tz]);

  const remove = async (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    if (!(await confirm({ title: `Delete "${row.title}"?`, action: 'Delete', destructive: true }))) return;
    const res = await jsonFetch(`/api/assistant/chats/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      notify.error(errorText(res.errors, "Couldn't delete"));
      return;
    }
    // The layout, which holds the list, isn't rendered again by a navigation: the refresh brings the list without it.
    if (open === id) router.push('/crm/assistant');
    router.refresh();
  };

  return (
    <>
      <DefaultLayout chats={rows} onDelete={(id) => void remove(id)}>
        {children}
      </DefaultLayout>
      <Fragment key="confirm">{dialog}</Fragment>
    </>
  );
}
