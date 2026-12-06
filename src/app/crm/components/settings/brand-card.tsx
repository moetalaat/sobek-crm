// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Card, CardContent } from '@/components/ui/card';

/** Brand (checklist E9), read-only: each value and the .env setting it comes from. An empty one reads "Not set". */
export function BrandCard({ rows }: { rows: [label: string, env: string, value: string][] }) {
  return (
    <Card>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {rows.map(([label, env, value]) => (
            <li key={env} data-brand-row={env} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <span className="w-36 shrink-0 text-muted-foreground">{label}</span>
              <span className={value ? 'min-w-0 truncate font-medium' : 'text-muted-foreground'}>{value || 'Not set'}</span>
              <code className="ms-auto text-xs text-muted-foreground">{env}</code>
            </li>
          ))}
        </ul>
        <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
          Set these in .env, then rebuild. Colours are the tokens at the top of src/styles/globals.css.
        </p>
      </CardContent>
    </Card>
  );
}
