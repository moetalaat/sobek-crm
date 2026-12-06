// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { MessageSquare } from 'lucide-react';
import type { Chat } from '@/lib/agent/assistant';
import type { ChatThread } from '@/app/ai/types';
import { ago } from '@/app/crm/lib/activity';

// The chats the owner pinned, kept per browser in localStorage `crm.assistant.pins`: a list of chat ids.

export const PINS_KEY = 'crm.assistant.pins';

type Reader = Pick<Storage, 'getItem'> | null;
type Writer = Pick<Storage, 'getItem' | 'setItem'> | null;

/** The pinned chat ids; anything unreadable (bad JSON, blocked storage) is none. */
export function readPins(s: Reader): number[] {
  try {
    const v: unknown = JSON.parse(s?.getItem(PINS_KEY) ?? 'null');
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
}

/** Pins the chat, or unpins it when it is pinned, and returns the new list. Storage that refuses the write just isn't written. */
export function togglePin(s: Writer, id: number): number[] {
  const now = readPins(s);
  const next = now.includes(id) ? now.filter((n) => n !== id) : [...now, id];
  try {
    s?.setItem(PINS_KEY, JSON.stringify(next));
  } catch {
    // The pin simply won't be remembered.
  }
  return next;
}

/** The AI frame's rows for the chats: pinned ones flagged, the provider's mark on each, the time as "5m ago" in tz. */
export function chatRows(chats: Chat[], pins: number[], marks: Record<string, string>, now: number, tz: string): ChatThread[] {
  return chats.map((c) => ({
    id: String(c.id),
    title: c.title,
    model: c.model,
    timestamp: ago(c.updatedAt, now, tz),
    isPinned: pins.includes(c.id),
    icon: MessageSquare,
    mark: marks[c.provider],
  }));
}

// The pins live in the browser, so the screens that show them read the stored text after they mount and hear of changes
// (this tab's through PINS_EVENT, other tabs' through `storage`).

export const PINS_EVENT = 'crm-pins-changed';

/** This browser's localStorage, or null where it is blocked. */
export function pinStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The stored pins as text: a stable snapshot for useSyncExternalStore. */
export function pinsSnapshot(): string | null {
  try {
    return pinStorage()?.getItem(PINS_KEY) ?? null;
  } catch {
    return null;
  }
}

export function subscribePins(onChange: () => void): () => void {
  window.addEventListener(PINS_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(PINS_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Pins or unpins the chat in this browser and tells the screens that show the pins. */
export function pinChat(id: number): void {
  togglePin(pinStorage(), id);
  window.dispatchEvent(new Event(PINS_EVENT));
}

/** The pinned ids in a stored text, as readPins reads them. */
export function parsePins(raw: string | null): number[] {
  return readPins({ getItem: () => raw });
}
