// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// The chat sheet's memory in localStorage `crm-dock`: whether it was open, and the chat it showed.

export const DOCK_KEY = 'crm-dock';

export type Dock = { open: boolean; chat: number | null };

type Reader = Pick<Storage, 'getItem'> | null;
type Writer = Pick<Storage, 'getItem' | 'setItem'> | null;

/** What is stored; anything unreadable is a closed sheet with no chat. */
export function readDock(s: Reader): Dock {
  try {
    const v: unknown = JSON.parse(s?.getItem(DOCK_KEY) ?? 'null');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { open: false, chat: null };
    const { open, chat } = v as { open?: unknown; chat?: unknown };
    return { open: open === true, chat: typeof chat === 'number' && Number.isSafeInteger(chat) && chat > 0 ? chat : null };
  } catch {
    return { open: false, chat: null };
  }
}

/** Stores the patch over what is there. Storage that is missing, full or blocked just isn't written. */
export function writeDock(s: Writer, patch: Partial<Dock>): Dock {
  const next = { ...readDock(s), ...patch };
  try {
    s?.setItem(DOCK_KEY, JSON.stringify(next));
  } catch {
    // The sheet simply won't remember.
  }
  return next;
}
