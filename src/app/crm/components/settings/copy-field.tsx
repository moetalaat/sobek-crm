// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Copy, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notify } from '@/app/crm/components/common/notify';
import { maskSecret } from '@/app/crm/lib/mcp-config';
import { copyText } from '@/lib/copyText';

/**
 * A value with a Copy button: a read-only input, or a pre block for several lines. With a `secret` the value shows
 * masked until `revealed` (the eye); Copy always copies the real text. The eye shows when `onReveal` is given.
 */
export function CopyField({
  value,
  label,
  block = false,
  secret,
  revealed = false,
  onReveal,
}: {
  value: string;
  label: string;
  block?: boolean;
  secret?: string | null;
  revealed?: boolean;
  onReveal?: () => void;
}) {
  const shown = secret && !revealed ? maskSecret(value, secret) : value;
  const copy = async () => (await copyText(value)) ? notify.success('Copied') : notify.error('Could not copy');
  const eye = secret && onReveal ? (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onReveal}
      aria-label={revealed ? 'Hide the token' : 'Show the token'}
      title={revealed ? 'Hide the token' : 'Show the token'}
    >
      {revealed ? <EyeOff /> : <Eye />}
    </Button>
  ) : null;
  const button = (
    <Button type="button" variant="outline" size="md" onClick={copy}>
      <Copy />
      Copy
    </Button>
  );

  if (block)
    return (
      <div className="flex items-start gap-2">
        <pre
          data-copy-field={label}
          aria-label={label}
          className="min-w-0 grow overflow-x-auto rounded-md border border-input bg-muted/50 px-3 py-2.5 font-mono text-xs leading-5"
        >
          {shown}
        </pre>
        {eye}
        {button}
      </div>
    );
  return (
    <div className="flex items-center gap-2">
      <Input data-copy-field={label} aria-label={label} readOnly value={shown} className="min-w-0 font-mono text-xs" />
      {eye}
      {button}
    </div>
  );
}
