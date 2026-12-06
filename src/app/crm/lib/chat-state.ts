// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { Chat } from '@/lib/agent/assistant';
import type { Item, Part } from '@/lib/agent/display';
import type { providerInfos } from '@/lib/settings';
import type { ChatFrame } from '@/app/crm/lib/sse';

/** A provider as the screens show it. Type-only, so no server code reaches the browser. */
export type ProviderInfo = ReturnType<typeof providerInfos>[number];

/** A conversation on screen: its chat once it has one, the stored items, the reply streaming in (null when none). */
export type ChatState = { chat: Chat | null; items: Item[]; live: Part[] | null; error: string | null };

/** The state after one frame. Text extends the last live text part or adds one; a tool adds a part. */
export function applyFrame(s: ChatState, f: ChatFrame): ChatState {
  switch (f.type) {
    case 'text': {
      const live = [...(s.live ?? [])];
      const last = live[live.length - 1];
      if (last?.kind === 'text') live[live.length - 1] = { kind: 'text', text: last.text + f.text };
      else live.push({ kind: 'text', text: f.text });
      return { ...s, live };
    }
    case 'tool':
      return { ...s, live: [...(s.live ?? []), { kind: 'tool', name: f.name }] };
    case 'chat':
      return { ...s, chat: f.chat };
    case 'error':
      return { ...s, error: f.message };
    case 'done':
      return s;
  }
}

/** The providers a chat can switch between: those with a key, plus the chat's own (showing the chat's model). */
export function providerChoices(providers: ProviderInfo[], chat: Chat | null): ProviderInfo[] {
  return providers.flatMap((p) => {
    if (chat && p.id === chat.provider) return [{ ...p, model: chat.model || p.model }];
    return p.keyed ? [p] : [];
  });
}

/**
 * What the chat header shows for the provider: the picker when there are several choices, a static "Name · model"
 * line for exactly one, and nothing when no provider has a key, not even a remembered chat's own provider.
 */
export function providerSlot(
  providers: ProviderInfo[],
  chat: Chat | null,
): { picker: ProviderInfo[] } | { line: ProviderInfo } | null {
  if (!providers.some((p) => p.keyed)) return null;
  const choices = providerChoices(providers, chat);
  if (choices.length > 1) return { picker: choices };
  return choices.length === 1 ? { line: choices[0] } : null;
}
