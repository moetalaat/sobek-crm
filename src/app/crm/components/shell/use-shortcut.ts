// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { useEffect, useRef } from 'react';

// A dialog (also while it animates out), an alert dialog, an open dropdown menu or an open select list.
// The sidebar's accordion nav is role="menu" too, but has no data-state, so it never counts.
const OPEN_LAYER = '[role=dialog], [role=alertdialog], [role=menu][data-state=open], [role=listbox][data-state=open]';

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest('input, textarea, select');
}

/**
 * A keyboard shortcut on the window.
 * - `meta`: Ctrl or Cmd must be held (without Alt or Shift).
 * - Plain keys are ignored with Ctrl, Cmd or Alt held, and while a dialog or a menu is open.
 * - Both are ignored while typing in a field (unless `whileTyping`), and when another handler already took the key.
 */
export function useShortcut(key: string, handler: () => void, opts: { meta?: boolean; whileTyping?: boolean } = {}) {
  const { meta = false, whileTyping = false } = opts;
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });

  useEffect(() => {
    const want = key.toLowerCase();
    const onKey = (e: KeyboardEvent) => {
      // Autofill sends keydown events without a key.
      if (typeof e.key !== 'string' || e.key.toLowerCase() !== want) return;
      if (e.defaultPrevented || e.isComposing) return;
      if (meta ? !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey : e.ctrlKey || e.metaKey || e.altKey) return;
      if (!whileTyping && typing(e.target)) return;
      if (!meta && document.querySelector(OPEN_LAYER)) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key, meta, whileTyping]);
}
