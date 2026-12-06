// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo } from 'react';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { ColumnDef } from '@tanstack/react-table';
import { Card, CardHeader, CardHeading, CardTable, CardTitle } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import type { Competitor, KeywordRow } from '@/lib/intel/types';
import { rankText } from '@/app/crm/lib/intel';

// D9: each tracked search with where the business and its first three rivals stand, in Google and in the map pack.

const DASH = <span className="text-muted-foreground">–</span>;

/** The first rivals the table gives a column. */
const RIVAL_COLUMNS = 3;

function buildColumns(rivals: Competitor[]): ColumnDef<KeywordRow>[] {
  return [
    {
      id: 'search',
      header: 'Search',
      size: 260,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="block truncate font-medium text-mono" title={row.original.keyword}>
          {row.original.keyword}
        </span>
      ),
    },
    {
      id: 'you',
      header: 'You',
      size: 130,
      enableSorting: false,
      cell: ({ row }) => rankText(row.original.pos.self?.organic, !row.original.done),
    },
    {
      id: 'pack',
      header: 'Map pack',
      size: 100,
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        if (!r.done) return null;
        const local = r.pos.self?.local;
        return local == null ? 'No' : `#${local}`;
      },
    },
    ...rivals.slice(0, RIVAL_COLUMNS).map(
      (c): ColumnDef<KeywordRow> => ({
        id: `rival-${c.key}`,
        header: () => (
          <span className="block truncate" title={c.name}>
            {c.name}
          </span>
        ),
        size: 150,
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          if (!r.done) return null;
          const p = r.pos[c.key];
          return (
            <>
              {p?.organic == null ? DASH : `#${p.organic}`}
              {p?.local == null ? '' : ` · map #${p.local}`}
            </>
          );
        },
      }),
    ),
    {
      id: 'leader',
      header: 'First in the map pack',
      size: 200,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="block truncate" title={row.original.leader ?? undefined}>
          {row.original.leader ?? '–'}
        </span>
      ),
    },
  ];
}

export function SearchesTable({ rows, rivals }: { rows: KeywordRow[]; rivals: Competitor[] }) {
  const columns = useMemo(() => buildColumns(rivals), [rivals]);
  const table = useReactTable({ columns, data: rows, getRowId: (r, index) => `${index}:${r.keyword}`, getCoreRowModel: getCoreRowModel() });
  return (
    <DataGrid table={table} recordCount={rows.length} emptyMessage="No searches">
      <Card>
        <CardHeader>
          <CardHeading>
            <CardTitle>Searches</CardTitle>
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
