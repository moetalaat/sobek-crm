// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MessagesSquare } from 'lucide-react';
import { BRAND } from '@/brand';
import { Button } from '@/components/ui/button';
import { ChatSheet } from '@/partials/topbar/chat-sheet';
import { notify } from '@/app/crm/components/common/notify';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { providerSlot, type ProviderInfo } from '@/app/crm/lib/chat-state';
import { readDock, writeDock } from '@/app/crm/lib/dock';
import { ChatComposer, ChatNoKey } from './chat-composer';
import { ChatTranscript } from './chat-transcript';
import { ProviderLine, ProviderMenu } from './provider-menu';
import { useChat } from './use-chat';

/** This browser's localStorage, or null where it is blocked. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The header's Chat button and the chat sheet: the assistant on every CRM page, sent the page that is open, so
 * "this lead" means the record on screen. The last chat and whether the sheet was open are kept per browser
 * (`crm-dock`); the Assistant page is the same chat at full size (Open in full).
 */
export function HeaderChat({
  providers,
  provider,
  ready,
}: {
  providers: ProviderInfo[];
  provider: string;
  ready: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // The unsent text, kept here because the sheet's content unmounts when it closes (not stored: this page only).
  const [draft, setDraft] = useState('');
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const { state, busy, send, stop, reset } = useChat({
    chatId: null,
    page: pathname,
    onChat: (c) => writeDock(storage(), { open: true, chat: c.id }),
    onDone: () => router.refresh(),
  });

  const show = useCallback((v: boolean) => {
    setOpen(v);
    writeDock(storage(), { open: v });
  }, []);

  // A full page load brings back the last chat, and opens the sheet again where it doesn't fill the screen.
  useEffect(() => {
    const dock = readDock(storage());
    if (dock.open && window.innerWidth >= 768) setOpen(true);
    if (dock.chat === null) return;
    void reset(dock.chat).then((found) => {
      // Gone (deleted on the Assistant page): forget it, unless a newer chat took its place meanwhile.
      if (!found && readDock(storage()).chat === dock.chat) writeDock(storage(), { chat: null });
    });
  }, [reset]);

  // The sheet is about the page under it: a new page (a link in an answer, Models and keys, Back) closes it.
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);
  const seen = useRef(pathname);
  useEffect(() => {
    if (seen.current === pathname) return;
    seen.current = pathname;
    if (isOpen.current) show(false);
  }, [pathname, show]);

  // The newest message in view.
  useEffect(() => {
    body?.scrollTo({ top: body.scrollHeight });
  }, [body, state]);

  const newChat = () => {
    void reset(null);
    writeDock(storage(), { chat: null });
    body?.parentElement?.querySelector<HTMLTextAreaElement>('[data-chat-input]')?.focus();
  };

  // Saves the provider new chats use; the chat on screen keeps its own, so a new one starts.
  const pick = async (id: string) => {
    setSaving(true);
    const res = await jsonFetch('/api/settings', { method: 'POST', json: { assistant: { provider: id } } });
    setSaving(false);
    if (!res.ok) {
      notify.error(errorText(res.errors, "Couldn't save"));
      return;
    }
    if (state.chat) newChat();
    router.refresh();
  };

  const slot = providerSlot(providers, state.chat);
  const current = state.chat?.provider ?? provider;
  const empty = !state.items.length && !state.live;
  const close = () => show(false);

  return (
    <ChatSheet
      trigger={
        <Button variant="outline" size="sm">
          <MessagesSquare />
          Chat
        </Button>
      }
      open={open}
      onOpenChange={show}
      agent={BRAND.agent}
      provider={
        slot && 'picker' in slot ? (
          <ProviderMenu compact providers={slot.picker} current={current} onPick={(id) => void pick(id)} />
        ) : slot ? (
          <ProviderLine provider={slot.line} />
        ) : null
      }
      canReset={!!state.chat || !empty}
      onReset={newChat}
      fullHref={state.chat ? `/crm/assistant?chat=${state.chat.id}` : '/crm/assistant'}
      bodyRef={setBody}
      footer={
        ready ? (
          <ChatComposer
            busy={busy}
            disabled={saving}
            placeholder={`Message ${BRAND.agent}`}
            onSend={(text) => void send(text)}
            onStop={stop}
            draft={draft}
            onDraft={setDraft}
          />
        ) : (
          <ChatNoKey onNavigate={close} />
        )
      }
    >
      {ready || !empty ? <ChatTranscript state={state} busy={busy} agent={BRAND.agent} onNavigate={close} /> : null}
    </ChatSheet>
  );
}
