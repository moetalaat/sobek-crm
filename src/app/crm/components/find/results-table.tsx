// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo } from 'react';
import type { MouseEvent } from 'react';
import Link from 'next/link';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { ColumnDef, OnChangeFn, Row, RowSelectionState } from '@tanstack/react-table';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardHeading, CardTable, CardTitle, CardToolbar } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable, DataGridTableRowSelect, DataGridTableRowSelectAll } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { domainOf, midBand } from '@/lib/intel/types';
import type { Search } from '@/lib/intel/types';
import { ago } from '@/app/crm/lib/activity';
import { searchTitle } from '@/app/crm/lib/find';
import type { FindRow } from '@/app/crm/lib/find';

// D8: the places of one search, as a data grid built like the record list's (C company-list.tsx). A row in the CRM
// shows an "In CRM" link and can't be ticked; the header checkbox ticks the free rows. A row click toggles its tick.

const DASH = <span className="text-muted-foreground">–</span>;
const stop = (e: MouseEvent) => e.stopPropagation();
const LINK = 'text-primary hover:underline';

export type FindMode = 'mid' | 'all';

/** What "Mid-level" means for this niche, for the tooltip. */
function bandText(query: string): string {
  const b = midBand(query);
  return `Rated ${b.minRating.toFixed(1)} to ${b.maxRating.toFixed(1)} with ${b.minReviews} to ${b.maxReviews} reviews, a website, not an ad or a chain, and ranked ${b.minRank} or lower on Maps.`;
}

function RowSelect({ row }: { row: Row<FindRow> }) {
  const crm = row.original.inCrm;
  return (
    <div className="absolute inset-0 flex items-center ps-4" onClick={stop}>
      {crm ? (
        <Link href={`/crm/${crm.module}/${crm.id}`} className={`text-xs font-medium ${LINK}`}>
          In CRM
        </Link>
      ) : (
        <DataGridTableRowSelect row={row} size="sm" />
      )}
    </div>
  );
}

const COLUMNS: ColumnDef<FindRow>[] = [
  {
    id: 'select',
    header: () => <DataGridTableRowSelectAll size="sm" />,
    cell: ({ row }) => <RowSelect row={row} />,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    size: 80,
    meta: { headerClassName: 'ps-4', cellClassName: 'ps-4' },
  },
  {
    id: 'rank',
    header: '#',
    cell: ({ row }) => (row.original.place.sponsored ? 'Ad' : row.original.place.rank || DASH),
    enableSorting: false,
    size: 56,
  },
  {
    id: 'name',
    header: 'Business',
    cell: ({ row }) => (
      <span className="block truncate font-medium text-mono" title={row.original.place.name}>
        {row.original.place.name}
      </span>
    ),
    enableSorting: false,
    size: 240,
  },
  {
    id: 'rating',
    header: 'Rating',
    cell: ({ row }) => row.original.place.rating ?? DASH,
    enableSorting: false,
    size: 80,
  },
  {
    id: 'reviews',
    header: 'Reviews',
    cell: ({ row }) => row.original.place.reviews ?? DASH,
    enableSorting: false,
    size: 90,
  },
  {
    id: 'website',
    header: 'Website',
    cell: ({ row }) => {
      const url = row.original.place.website;
      const domain = domainOf(url);
      if (!url || !domain) return <span className="text-muted-foreground">No website</span>;
      return (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={stop} className={`block truncate ${LINK}`}>
          {domain}
        </a>
      );
    },
    enableSorting: false,
    size: 190,
  },
  {
    id: 'phone',
    header: 'Phone',
    cell: ({ row }) => row.original.place.phone || DASH,
    enableSorting: false,
    size: 150,
  },
  {
    id: 'address',
    header: 'Address',
    cell: ({ row }) => {
      const { address, mapsUrl } = row.original.place;
      if (!address) return DASH;
      if (!mapsUrl) return <span className="block truncate">{address}</span>;
      return (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
          title={address}
          className={`block truncate ${LINK}`}
        >
          {address}
        </a>
      );
    },
    enableSorting: false,
    size: 280,
  },
];

export function ResultsTable({
  search,
  rows,
  counts,
  mode,
  onMode,
  picks,
  onPicks,
  busy,
  onAgain,
  now,
  zone,
}: {
  search: Search;
  rows: FindRow[];
  counts: { mid: number; all: number };
  mode: FindMode;
  onMode(mode: FindMode): void;
  picks: Set<number>;
  onPicks(picks: Set<number>): void;
  busy: boolean;
  onAgain(): void;
  now: number;
  zone: string;
}) {
  // Rows are keyed by their place index, so the ticks are the picks.
  const rowSelection = useMemo<RowSelectionState>(() => Object.fromEntries([...picks].map((i) => [String(i), true])), [picks]);
  const onRowSelectionChange: OnChangeFn<RowSelectionState> = (updater) => {
    const next = typeof updater === 'function' ? updater(rowSelection) : updater;
    onPicks(new Set(Object.keys(next).filter((id) => next[id]).map(Number)));
  };
  const table = useReactTable({
    columns: COLUMNS,
    data: rows,
    getRowId: (r) => String(r.index),
    state: { rowSelection },
    enableRowSelection: (row) => !row.original.inCrm,
    onRowSelectionChange,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      onRowClick={(r: FindRow) => {
        if (r.inCrm) return;
        const next = new Set(picks);
        if (!next.delete(r.index)) next.add(r.index);
        onPicks(next);
      }}
      emptyMessage={
        <div className="sticky start-1/2 w-fit -translate-x-1/2 rtl:translate-x-1/2">
          {mode === 'mid' ? 'No mid-level businesses in this search' : 'No businesses found'}
        </div>
      }
      tableLayout={{ cellBorder: false }}
    >
      <Card className="min-w-0">
        <CardHeader className="flex-wrap gap-y-3 py-3">
          <CardHeading className="space-y-0.5">
            <CardTitle>{searchTitle(search)}</CardTitle>
            {search.at !== null ? (
              <span className="block text-xs font-normal text-muted-foreground">Searched {ago(search.at, now, zone)}</span>
            ) : null}
          </CardHeading>
          <CardToolbar className="flex-wrap">
            <ToggleGroup type="single" variant="outline" size="sm" value={mode} onValueChange={(v) => v && onMode(v as FindMode)}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value="mid" className="px-3">
                    Mid-level {counts.mid}
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent className="max-w-64">{bandText(search.query)}</TooltipContent>
              </Tooltip>
              <ToggleGroupItem value="all" className="px-3">
                All {counts.all}
              </ToggleGroupItem>
            </ToggleGroup>
            <Button size="sm" variant="outline" disabled={busy} onClick={onAgain}>
              {busy ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              Search again
            </Button>
          </CardToolbar>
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
