// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { useShortcut } from '@/app/crm/components/shell/use-shortcut';
import { errorText, jsonFetch } from '@/app/crm/lib/api';

/**
 * Profile, Playbook and Pitch rules (checklist E7): one text each, with its default behind Reset. When the server's text
 * turns back into the default (`custom` goes false) because of a Reset, here or in another tab, the box takes it; a save that
 * merely equals the default keeps what is being typed.
 */
export function GuideEditor({ name, text: initial, custom }: { name: 'profile' | 'playbook' | 'pitch'; text: string; custom: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [wasCustom, setWasCustom] = useState(custom);
  if (wasCustom !== custom) {
    setWasCustom(custom);
    // saved !== initial: a Reset, here or in another tab. If the owner's own save made the text equal the default,
    // saved already equals initial and the text being typed stays.
    if (!custom && saved !== initial) {
      setText(initial);
      setSaved(initial);
    }
  }
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  // null resets to the default.
  async function save(next: string | null) {
    if (busy) return;
    setBusy(true);
    const res = await jsonFetch('/api/settings', { method: 'POST', json: { guide: { key: name, text: next } } });
    setBusy(false);
    if (!res.ok) return notify.error(errorText(res.errors, "Couldn't save"));
    notify.success(next === null ? 'Reset to default' : 'Saved');
    if (next !== null) setSaved(next);
    router.refresh();
  }

  async function reset() {
    if (await confirm({ title: 'Replace your text with the default?', action: 'Reset to default', destructive: true })) await save(null);
  }

  // Ctrl or Cmd+S saves, in the text box too, and also when nothing changed.
  useShortcut('s', () => void save(text), { meta: true, whileTyping: true });

  return (
    <Card>
      <CardContent className="space-y-4">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck
          aria-label={`${name} text`}
          className="h-[calc(100dvh-20rem)] min-h-72 resize-none font-mono text-[0.8125rem]"
        />
        <div className="flex items-center gap-2">
          {custom ? (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void reset()}>
              Reset to default
            </Button>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="ms-auto">
                <Button size="sm" disabled={busy || text === saved} onClick={() => void save(text)}>
                  Save
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>Ctrl+S</TooltipContent>
          </Tooltip>
        </div>
      </CardContent>
      {dialog}
    </Card>
  );
}
