// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo } from 'react';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardHeading, CardTable, CardTitle } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { Progress } from '@/components/ui/progress';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import type { Competitor } from '@/lib/intel/types';
import { TONE_COLOR, scoreTone, visibilityValue } from '@/app/crm/lib/intel';
import { OptionDot } from '@/app/crm/components/common/option-dot';

// D9: the business first as "You", then its rivals from the Maps search: how each one looks in Maps, on the web and in
// Google. Site health says why a score is missing: unreachable, still being checked, or no site at all.

const DASH = <span className="text-muted-foreground">–</span>;

/** A score with its colour dot; a missing one is a dash. */
function Score({ value, speed = false }: { value: number | null | undefined; speed?: boolean }) {
  if (value == null) return DASH;
  return (
    <span className="inline-flex items-center gap-1.5">
      <OptionDot color={TONE_COLOR[scoreTone(value, speed)]} />
      {value}
    </span>
  );
}

function Health({ c }: { c: Competitor }) {
  if (c.site) return <Score value={c.site.overall} />;
  if (c.siteError)
    return (
      <span className="text-destructive" title={c.siteError}>
        Unreachable
      </span>
    );
  return <span className="text-muted-foreground">{c.website ? 'Checking' : 'No site'}</span>;
}

const columns: ColumnDef<Competitor>[] = [
  {
    id: 'business',
    header: 'Business',
    size: 240,
    enableSorting: false,
    cell: ({ row }) => {
      const c = row.original;
      return (
        <div className="flex min-w-0 items-center gap-2">
          {c.self ? <Badge variant="primary" appearance="light" size="sm">You</Badge> : null}
          <span className="truncate font-medium text-mono" title={c.name}>
            {c.name}
          </span>
        </div>
      );
    },
  },
  {
    id: 'maps',
    header: 'Maps',
    size: 80,
    enableSorting: false,
    cell: ({ row }) => (row.original.mapsRank == null ? DASH : `#${row.original.mapsRank}`),
  },
  {
    id: 'rating',
    header: 'Rating',
    size: 80,
    enableSorting: false,
    cell: ({ row }) => (row.original.rating == null ? DASH : row.original.rating.toFixed(1)),
  },
  {
    id: 'reviews',
    header: 'Reviews',
    size: 90,
    enableSorting: false,
    cell: ({ row }) => (row.original.reviews == null ? DASH : row.original.reviews.toLocaleString('en-US')),
  },
  { id: 'health', header: 'Site health', size: 120, enableSorting: false, cell: ({ row }) => <Health c={row.original} /> },
  {
    id: 'speed',
    header: 'Speed',
    size: 80,
    enableSorting: false,
    cell: ({ row }) => <Score value={row.original.site?.speedScore} speed />,
  },
  { id: 'top10', header: 'Top 10', size: 80, enableSorting: false, cell: ({ row }) => row.original.top10 },
  {
    id: 'visibility',
    header: 'Visibility',
    size: 160,
    enableSorting: false,
    cell: ({ row }) => {
      const v = row.original.visibility;
      return (
        <div className="flex items-center gap-2">
          <Progress value={visibilityValue(v)} className="w-24" />
          <span className="tabular-nums">{Math.round(v)}</span>
        </div>
      );
    },
  },
];

export function RivalsTable({ self, rivals }: { self: Competitor | null; rivals: Competitor[] }) {
  const data = useMemo(() => (self ? [self, ...rivals] : rivals), [self, rivals]);
  const table = useReactTable({ columns, data, getRowId: (c) => c.key, getCoreRowModel: getCoreRowModel() });
  return (
    <DataGrid table={table} recordCount={data.length} emptyMessage="No businesses found">
      <Card>
        <CardHeader>
          <CardHeading>
            <CardTitle>Rivals</CardTitle>
          </CardHeading>
        </CardHeader>
        <CardTable>
          <ScrollArea>
            <DataGridTable />
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </CardTable>
      </Card>
    </DataGrid>
  );
}
