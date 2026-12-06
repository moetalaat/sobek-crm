// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { ChevronRight, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { OfferingStats as Stats, StatRow } from '@/app/crm/lib/offering-stats';

// How the offerings that went out did (checklist B9), under the offerings' page header: seven tiles in
// C app/crm/dashboard/stats.tsx's card look, then "What's working" (C app/crm/company's collapsible sections), by type
// and by niche. Counted over every offering in the niche scope; search, filters and the tab don't change it.

const COLUMNS: { label: string; value(r: StatRow): string | number }[] = [
  { label: 'Made', value: (r) => r.made },
  { label: 'Sent', value: (r) => r.sent },
  { label: 'No answer', value: (r) => r.noAnswer },
  { label: 'Replied', value: (r) => r.replied },
  { label: 'Approved', value: (r) => r.approved },
  { label: 'Rejected', value: (r) => r.rejected },
  { label: 'Answer rate', value: (r) => r.answerRate },
  { label: 'Approval rate', value: (r) => r.approvalRate },
];

function Breakdown({ title, rows }: { title: string; rows: StatRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="whitespace-nowrap">{title}</TableHead>
          {COLUMNS.map((c) => (
            <TableHead key={c.label} className="text-end whitespace-nowrap">
              {c.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell className="font-medium whitespace-nowrap">{r.key}</TableCell>
            {COLUMNS.map((c) => (
              <TableCell key={c.label} className="text-end tabular-nums">
                {c.value(r)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function OfferingStats({ stats }: { stats: Stats }) {
  const tiles: [string, string | number][] = [
    ['Sent', stats.sent],
    ['No answer', stats.noAnswer],
    ['Replied', stats.replied],
    ['Approved', stats.approved],
    ['Rejected', stats.rejected],
    ['Answer rate', stats.answerRate],
    ['Approval rate', stats.approvalRate],
  ];
  return (
    <div className="px-4 pt-4 space-y-2.5">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
        {tiles.map(([title, value]) => (
          <Card key={title}>
            <CardHeader className="border-0">
              <CardTitle className="text-muted-foreground text-sm font-medium">{title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <span className="text-2xl font-medium text-foreground tracking-tight">{value}</span>
            </CardContent>
          </Card>
        ))}
      </div>
      {stats.byType.length ? (
        <Collapsible className="space-y-2">
          <CollapsibleTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="text-sm [&:not(:hover)[data-state=open]]:bg-transparent hover:bg-accent ps-1.5"
            >
              <TrendingUp />
              What&apos;s working
              <ChevronRight className="[[data-state=open]_&]:rotate-90" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Card className="shadow-none">
              {/* A grid, as CardTable is, so each table scrolls inside the card and never widens the page. */}
              <CardContent className="grid gap-4 p-3.5">
                <Breakdown title="Type" rows={stats.byType} />
                <Breakdown title="Niche" rows={stats.byNiche} />
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
