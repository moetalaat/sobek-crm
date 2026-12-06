// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Chat } from '@/lib/agent/assistant';
import type { Item } from '@/lib/agent/display';
import { BRAND } from '@/brand';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/components/layouts/ai/components/toolbar';
import { ChatMessage } from '@/app/ai/components/chat-message';
import { ChatMessages } from '@/app/ai/components/chat-messages';
import { ChatStarter } from '@/app/ai/components/chat-starter';
import { ChatStarterHeader } from '@/app/ai/components/chat-starter-header';
import { notify } from '@/app/crm/components/common/notify';
import { ChatNoKey } from '@/app/crm/components/chat/chat-composer';
import { ChatParts } from '@/app/crm/components/chat/chat-transcript';
import { ProviderMenu } from '@/app/crm/components/chat/provider-menu';
import { useChat } from '@/app/crm/components/chat/use-chat';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import type { ChatState, ProviderInfo } from '@/app/crm/lib/chat-state';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { CircleAlert } from 'lucide-react';

/**
 * One chat on the Assistant page (follows C's app/ai/chat/page.tsx): the toolbar with the chat's title and the
 * provider picker, the thread, and the composer. The page keys it by chat, so each chat mounts fresh.
 */
export function AssistantChat({
  chat,
  items,
  ready,
  providers,
  provider,
}: {
  chat: Chat | null;
  items: Item[];
  ready: boolean;
  providers: ProviderInfo[];
  provider: string;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const { state, busy, send, stop, reset } = useChat({
    chatId: null,
    // A new chat gets its address now, without a navigation: the URL is then the chat's, for a reload or a copy.
    onChat: (c) => history.replaceState(null, '', `?chat=${c.id}`),
    onDone: () => router.refresh(),
  });

  // The chat the server rendered is loaded for sending: until it is, a message would start a new chat.
  const chatId = chat?.id ?? null;
  const [loading, setLoading] = useState(chatId !== null);
  useEffect(() => {
    if (chatId === null) return;
    let live = true;
    void reset(chatId).then(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [chatId, reset]);

  // Until the stored chat is loaded, the server's items are shown.
  const view = useMemo<ChatState>(
    () => (state.chat || state.items.length || state.live ? state : { chat, items, live: null, error: null }),
    [state, chat, items],
  );
  const empty = !view.items.length && !view.live;

  // The newest message in view.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [view]);

  // Saves the provider new chats use; a chat that is open keeps its own, so a new one starts.
  const pick = async (id: string) => {
    setSaving(true);
    const res = await jsonFetch('/api/settings', { method: 'POST', json: { assistant: { provider: id } } });
    setSaving(false);
    if (!res.ok) {
      notify.error(errorText(res.errors, "Couldn't save"));
      return;
    }
    if (chat) router.push('/crm/assistant');
    else router.refresh();
  };

  const title = view.chat?.title ?? chat?.title ?? 'New chat';
  const placeholder = `Message ${BRAND.agent}`;
  const composer = (compact: boolean) => (
    <ChatStarter
      busy={busy}
      disabled={saving || loading}
      placeholder={placeholder}
      onSend={(text) => void send(text)}
      onStop={stop}
      compact={compact}
      className={compact ? 'p-0' : undefined}
    />
  );

  return (
    <div className="container-fluid flex flex-col h-[calc(100vh-var(--header-height-mobile)-1.25rem)] lg:h-[calc(100vh-2.2rem)]">
      <Toolbar>
        <ToolbarHeading>
          <h1 className="text-lg font-semibold truncate">{title}</h1>
        </ToolbarHeading>
        <ToolbarActions>
          {ready ? (
            <ProviderMenu providers={providers} current={view.chat?.provider ?? provider} onPick={(id) => void pick(id)} />
          ) : null}
        </ToolbarActions>
      </Toolbar>

      <div className="flex-1 flex flex-col rounded-lg bg-background overflow-hidden min-h-0">
        {empty ? (
          ready ? (
            composer(false)
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 p-6">
              <ChatStarterHeader />
              <div className="w-full max-w-3xl rounded-2xl border shadow-lg">
                <ChatNoKey />
              </div>
            </div>
          )
        ) : (
          <>
            <ChatMessages className="flex-1 overflow-y-auto px-6 py-4 min-h-0">
              {view.items.map((item, i) =>
                item.role === 'user' ? (
                  <ChatMessage key={i} role="user">
                    {item.text}
                  </ChatMessage>
                ) : (
                  <ChatMessage key={i} role="assistant">
                    <ChatParts parts={item.parts} />
                  </ChatMessage>
                ),
              )}
              {view.live ? (
                <ChatMessage role="assistant">
                  {view.live.length ? <ChatParts parts={view.live} /> : null}
                  {busy ? (
                    <span role="status" className={view.live.length ? 'mt-2.5 flex' : 'flex py-1'}>
                      <span className="size-2 rounded-full bg-current animate-pulse" />
                      <span className="sr-only">Working</span>
                    </span>
                  ) : null}
                </ChatMessage>
              ) : null}
              {view.error && !view.live ? (
                <Alert variant="destructive" appearance="light" size="sm">
                  <AlertIcon>
                    <CircleAlert />
                  </AlertIcon>
                  <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{view.error}</AlertTitle>
                </Alert>
              ) : null}
              <div ref={end} />
            </ChatMessages>
            <div className="p-4 pb-6">
              <div className="max-w-3xl mx-auto w-full">
                {ready ? (
                  composer(true)
                ) : (
                  <div className="rounded-2xl border shadow-lg">
                    <ChatNoKey />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
