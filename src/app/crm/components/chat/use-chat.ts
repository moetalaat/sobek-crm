// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Chat } from '@/lib/agent/assistant';
import type { Item } from '@/lib/agent/display';
import { jsonFetch } from '@/app/crm/lib/api';
import { applyFrame, type ChatState } from '@/app/crm/lib/chat-state';
import { createLatest } from '@/app/crm/lib/latest';
import { readFrames } from '@/app/crm/lib/sse';

const EMPTY: ChatState = { chat: null, items: [], live: null, error: null };

async function stored(id: number): Promise<{ chat: Chat; items: Item[] } | null> {
  const res = await jsonFetch<{ chat: Chat; items: Item[] }>(`/api/assistant/chats/${id}`);
  return res.ok && res.data ? res.data : null;
}

/**
 * One conversation with /api/assistant: the items on screen, the reply streaming in, send, stop and reset.
 * - `chatId` is the chat shown first (loaded on mount); `page` goes with every message (the page under the chat).
 * - However a reply's stream ends (done, an error, Stop or a cut), the stored chat then replaces what streamed in.
 * - `reset(id)` shows another chat (null: a new one). It resolves false when that chat could not be loaded.
 * - Leaving the page doesn't stop a reply: the run finishes on the server and is stored.
 */
export function useChat({
  chatId,
  page,
  onChat,
  onDone,
}: {
  chatId: number | null;
  page?: string;
  onChat?(c: Chat): void;
  onDone?(): void;
}) {
  const [state, setState] = useState<ChatState>(EMPTY);
  const opts = useRef({ page, onChat, onDone });
  useEffect(() => {
    opts.current = { page, onChat, onDone };
  });
  // The newest send or reset wins: an older one still in flight leaves the state alone.
  const latest = useRef(createLatest());
  const abort = useRef<AbortController | null>(null);
  // The chat on screen, known before React renders it.
  const current = useRef<number | null>(null);
  const running = useRef(false);

  const reset = useCallback(async (chat: number | null): Promise<boolean> => {
    abort.current?.abort();
    abort.current = null;
    running.current = false;
    current.current = null;
    const ticket = latest.current.next();
    setState(EMPTY);
    if (chat === null) return true;
    const found = await stored(chat);
    if (!found) return false;
    // Found, but shown only if nothing newer (another reset, a send) came since.
    if (latest.current.isLatest(ticket)) {
      current.current = found.chat.id;
      setState({ chat: found.chat, items: found.items, live: null, error: null });
    }
    return true;
  }, []);

  const send = useCallback(async (text: string) => {
    const said = text.trim();
    if (!said || running.current) return;
    running.current = true;
    const ticket = latest.current.next();
    const ctrl = new AbortController();
    abort.current = ctrl;
    let failed: string | null = null;
    setState((s) => ({ ...s, items: [...s.items, { role: 'user', text: said }], live: [], error: null }));

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chatId: current.current, text: said, page: opts.current.page }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) failed = `Request failed (${res.status})`;
      else
        for await (const frame of readFrames(res.body)) {
          if (!latest.current.isLatest(ticket)) break;
          if (frame.type === 'chat') {
            current.current = frame.chat.id;
            opts.current.onChat?.(frame.chat);
          }
          if (frame.type === 'error') failed = frame.message;
          setState((s) => applyFrame(s, frame));
        }
    } catch (e) {
      // Stop shows nothing; a dropped connection shows why.
      if (!ctrl.signal.aborted) failed = e instanceof Error ? e.message : 'Something went wrong';
    }
    if (abort.current === ctrl) abort.current = null;

    if (latest.current.isLatest(ticket)) {
      const id = current.current;
      const found = id === null ? null : await stored(id);
      if (latest.current.isLatest(ticket)) {
        setState((s) => ({
          chat: found?.chat ?? s.chat,
          // Without the stored chat, the streamed reply stays on screen rather than vanishing.
          items: found?.items ?? (s.live?.length ? [...s.items, { role: 'assistant', parts: s.live }] : s.items),
          live: null,
          error: failed,
        }));
        running.current = false;
      }
    }
    opts.current.onDone?.();
  }, []);

  const stop = useCallback(() => abort.current?.abort(), []);

  useEffect(() => {
    if (chatId !== null) void reset(chatId);
  }, [chatId, reset]);

  return { state, busy: state.live !== null, send, stop, reset };
}
