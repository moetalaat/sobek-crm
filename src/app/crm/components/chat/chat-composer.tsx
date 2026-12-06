// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/** Enter sends; Shift+Enter breaks the line, and Enter that ends an IME composition is left alone. */
export function composerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>, send: () => void): void {
  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
  e.preventDefault();
  send();
}

/** The textarea's height follows its text, up to `max` px; past that it scrolls. */
export function growTextarea(el: HTMLTextAreaElement, max = 200): void {
  el.style.height = 'auto';
  const borders = el.offsetHeight - el.clientHeight;
  el.style.height = `${Math.min(el.scrollHeight + borders, max)}px`;
}

/**
 * The chat sheet's message box: Send, or Stop while a reply streams in. `disabled` holds sending back (the text
 * can still be typed), e.g. while the provider is being switched. With `draft` and `onDraft` the caller keeps the
 * text, so an unsent draft outlives the composer; without them the composer keeps its own. Sending clears it.
 */
export function ChatComposer({
  busy,
  disabled = false,
  placeholder,
  onSend,
  onStop,
  draft,
  onDraft,
}: {
  busy: boolean;
  disabled?: boolean;
  placeholder: string;
  onSend(text: string): void;
  onStop(): void;
  draft?: string;
  onDraft?(text: string): void;
}) {
  const [own, setOwn] = useState('');
  const text = draft ?? own;
  const setText = onDraft ?? setOwn;
  const box = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (box.current) growTextarea(box.current);
  }, [text]);

  // A draft that comes back with the composer: the caret goes after it.
  useEffect(() => {
    const el = box.current;
    if (el?.value) el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const send = () => {
    if (!text.trim() || busy || disabled) return;
    onSend(text);
    setText('');
  };

  return (
    <div className="p-5 flex items-center gap-2 relative">
      <Textarea
        ref={box}
        rows={1}
        value={text}
        autoFocus
        data-chat-input
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => composerKeyDown(e, send)}
        className="w-full pe-20 py-4 resize-none"
      />
      <div className="absolute end-7 top-1/2 -translate-y-1/2 flex gap-2">
        {busy ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onStop();
              // Stop gives way to Send under the pointer: the box keeps the focus for the next message.
              box.current?.focus();
            }}
          >
            Stop
          </Button>
        ) : (
          <Button size="sm" variant="mono" onClick={send} disabled={disabled || !text.trim()}>
            Send
          </Button>
        )}
      </div>
    </div>
  );
}

/** Without an API key the composer gives way to where keys are set. */
export function ChatNoKey({ onNavigate }: { onNavigate?(): void }) {
  return (
    <div className="p-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <span className="text-secondary-foreground">Add an API key to .env and restart the app.</span>
      <Button variant="primary" mode="link" underline="solid" asChild>
        <Link href="/crm/settings/assistant" onClick={onNavigate}>
          Models and keys
        </Link>
      </Button>
    </div>
  );
}
