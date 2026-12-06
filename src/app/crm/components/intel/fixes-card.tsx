// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from '@/components/ui/card';
import type { Fix } from '@/lib/intel/types';
import { OptionDot } from '@/app/crm/components/common/option-dot';

// D9: what to fix first, most important first (the server orders them): an impact dot, High, Medium or Low, a title
// and the detail. Empty, it says whether checks are still running.

const IMPACT = {
  high: { label: 'High', color: 'var(--bad)' },
  medium: { label: 'Medium', color: 'var(--s4)' },
  low: { label: 'Low', color: 'var(--s8)' },
} as const;

export function FixesCard({ fixes, pending }: { fixes: Fix[]; pending: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardHeading>
          <CardTitle>What to fix first</CardTitle>
        </CardHeading>
        <CardToolbar>
          <Badge variant="secondary" size="sm">
            {fixes.length}
          </Badge>
        </CardToolbar>
      </CardHeader>
      <CardContent className="p-0">
        {fixes.length ? (
          <ul className="divide-y divide-border">
            {fixes.map((f, i) => (
              <li key={i} className="flex flex-col gap-1 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <OptionDot color={IMPACT[f.impact].color} />
                  <span className="text-xs font-medium text-muted-foreground">{IMPACT[f.impact].label}</span>
                  <span className="min-w-0 text-sm font-medium text-mono [overflow-wrap:anywhere]">{f.title}</span>
                </div>
                <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{f.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-6 text-center text-sm text-muted-foreground">{pending ? 'Waiting for the checks' : 'Nothing found'}</p>
        )}
      </CardContent>
    </Card>
  );
}
