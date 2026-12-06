// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { Kpi } from '@/app/crm/lib/home';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// C app/crm/dashboard/stats.tsx, subtracted to the label, the value and the sub-line.

export function KpiCards({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
      {kpis.map((k) => (
        <Card key={k.label}>
          <CardHeader className="border-0">
            <CardTitle className="text-muted-foreground text-sm font-medium">{k.label}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="text-2xl font-medium text-foreground tracking-tight">{k.value}</div>
            <div className="text-xs text-muted-foreground mt-2 border-t pt-2.5">{k.sub}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
