// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { BadgeDot } from '@/components/ui/badge';

/** A select option's colour (`var(--s1)`…`var(--s8)`, `var(--good)`, `var(--bad)`); grey when it has none. */
export function OptionDot({ color }: { color: string | null }) {
  return <BadgeDot className="size-2 shrink-0 opacity-100" style={{ background: color ?? 'var(--s8)' }} />;
}
