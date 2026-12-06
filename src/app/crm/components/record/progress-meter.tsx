// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Progress } from '@/components/ui/progress';

/** How far a record is along its board field (checklist C4), display only: Metronic's progress bar up to the current
 *  step in that option's colour, the value on the left and "<i+1> of <n>" on the right. `steps` and `index` come
 *  from progress() in lib/record.ts. */
export function ProgressMeter({ label, steps, index, color }: { label: string; steps: string[]; index: number; color: string | null }) {
  const of = `${index + 1} of ${steps.length}`;
  return (
    <div className="space-y-1.5">
      <Progress
        aria-label={label}
        value={((index + 1) / steps.length) * 100}
        getValueLabel={() => of}
        indicatorClassName="bg-current"
        style={{ color: color ?? 'var(--s8)' }}
      />
      <div className="flex items-center justify-between gap-2.5 text-xs">
        <span className="min-w-0 truncate font-medium text-mono">{steps[index]}</span>
        <span className="shrink-0 text-muted-foreground">{of}</span>
      </div>
    </div>
  );
}
