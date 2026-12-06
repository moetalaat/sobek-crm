// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import Link from 'next/link';
import type {
  ColumnDef,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  OnChangeFn,
  Row,
  VisibilityState,
} from '@tanstack/react-table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridTableRowSelect, DataGridTableRowSelectAll } from '@/components/ui/data-grid-table';
import { columnLabel, fieldOf, initials } from '@/lib/crmTypes';
import type { CrmRecord, FieldType, Labels, ModuleKey } from '@/lib/crmTypes';
import { columnKeys, columnsKey, readColumns } from '@/app/crm/lib/list-state';
import { FieldValue } from '@/app/crm/components/common/field-value';
import { ZoneDay } from '@/app/crm/components/common/time-zone';

// A list's columns: the row select, the name (always shown), the fields and Created/Modified (checklist B3).
// Which columns show, and in what order, is kept per browser (localStorage `crm.cols.<module>`); pins and widths
// only for the browser session (sessionStorage `crm.grid.<module>`).

const WIDTHS: Record<FieldType, number> = {
  text: 160,
  email: 220,
  phone: 150,
  url: 200,
  select: 160,
  date: 120,
  datetime: 170,
  number: 130,
  currency: 140,
  textarea: 220,
  lookup: 190,
  tags: 240,
};

/** Initials avatars: round for people, square for companies; other modules show the name alone. */
const AVATARS: Partial<Record<ModuleKey, string>> = { leads: '', contacts: '', accounts: 'rounded-md' };

const stop = (e: MouseEvent) => e.stopPropagation();

function NameCell({ module, record }: { module: ModuleKey; record: CrmRecord }) {
  const avatar = AVATARS[module];
  // min-h-6.5: rows come out at Metronic's default 51 px whatever the module.
  return (
    <Link href={`/crm/${module}/${record.id}`} onClick={stop} className="group flex min-h-6.5 items-center gap-2">
      {avatar !== undefined ? (
        <Avatar className="size-6.5" aria-hidden>
          <AvatarFallback className={avatar}>{initials(record.name)}</AvatarFallback>
        </Avatar>
      ) : null}
      <span className="truncate font-medium text-foreground group-hover:text-primary">{record.name}</span>
    </Link>
  );
}

function RowSelect({ row }: { row: Row<CrmRecord> }) {
  // The whole cell belongs to the checkbox, so a near miss doesn't open the record.
  return (
    <div className="absolute inset-0 flex items-center ps-4" onClick={stop}>
      <DataGridTableRowSelect row={row} size="sm" />
    </div>
  );
}

function buildColumns(module: ModuleKey, labels: Labels): ColumnDef<CrmRecord>[] {
  const select: ColumnDef<CrmRecord> = {
    id: 'select',
    header: () => <DataGridTableRowSelectAll size="sm" />,
    cell: ({ row }) => <RowSelect row={row} />,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    size: 40,
    meta: { headerClassName: 'ps-4', cellClassName: 'ps-4' },
  };
  const name: ColumnDef<CrmRecord> = {
    id: 'name',
    accessorFn: (r) => r.name,
    header: ({ column }) => <DataGridColumnHeader title="Name" column={column} />,
    cell: ({ row }) => <NameCell module={module} record={row.original} />,
    size: 240,
    enableHiding: false,
    meta: { headerTitle: 'Name' },
  };
  const fields = columnKeys(module).flatMap((key): ColumnDef<CrmRecord>[] => {
    const field = fieldOf(module, key);
    if (!field || key === 'name') return [];
    return [
      {
        id: key,
        accessorFn: (r) => r.data[key],
        header: ({ column }) => <DataGridColumnHeader title={field.label} column={column} />,
        cell: ({ row }) => <FieldValue field={field} value={row.original.data[key]} labels={labels} />,
        size: WIDTHS[field.type],
        meta: { headerTitle: field.label },
      },
    ];
  });
  const dated = (id: 'createdAt' | 'updatedAt'): ColumnDef<CrmRecord> => {
    const title = columnLabel(module, id);
    return {
      id,
      accessorFn: (r) => r[id],
      header: ({ column }) => <DataGridColumnHeader title={title} column={column} />,
      // A day in the viewer's time zone, which the server knows from the tz cookie, so its HTML already agrees.
      cell: ({ row }) => <ZoneDay ts={row.original[id]} />,
      size: 120,
      meta: { headerTitle: title },
    };
  };
  return [select, name, ...fields, dated('createdAt'), dated('updatedAt')];
}

// Browser storage behind useSyncExternalStore: the server and the first client render see nothing saved.
type Area = 'localStorage' | 'sessionStorage';
const listeners = new Set<() => void>();
// Where the browser blocks storage, a change still holds until the page reloads.
const fallback = new Map<string, string | null>();

function readStored(area: Area, key: string): string | null {
  const id = `${area}:${key}`;
  if (fallback.has(id)) return fallback.get(id) ?? null;
  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
}

function writeStored(area: Area, key: string, value: string | null) {
  const id = `${area}:${key}`;
  try {
    if (value === null) window[area].removeItem(key);
    else window[area].setItem(key, value);
    fallback.delete(id);
  } catch {
    fallback.set(id, value);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function useStored(area: Area, key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readStored(area, key),
    () => null,
  );
}

type Grid = { pinning: ColumnPinningState; sizing: ColumnSizingState };

const gridKey = (module: ModuleKey) => `crm.grid.${module}`;

function readGrid(raw: string | null, keys: string[]): Grid {
  let saved: unknown = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const grid = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Grid, Record<string, unknown>>>;
  const known = ['select', ...keys];
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && known.includes(k)) : []);
  const sizing: ColumnSizingState = {};
  for (const [k, v] of Object.entries(grid.sizing ?? {})) if (known.includes(k) && typeof v === 'number' && Number.isFinite(v)) sizing[k] = v;
  return { pinning: { left: ids(grid.pinning?.left), right: ids(grid.pinning?.right) }, sizing };
}

const apply = <T,>(updater: T | ((old: T) => T), old: T): T =>
  typeof updater === 'function' ? (updater as (old: T) => T)(old) : updater;

/** The table's columns and their state, with the handlers that keep it. */
export function useListColumns(module: ModuleKey, labels: Labels) {
  const keys = useMemo(() => columnKeys(module), [module]);
  const columns = useMemo(() => buildColumns(module, labels), [module, labels]);
  const colsRaw = useStored('localStorage', columnsKey(module));
  const gridRaw = useStored('sessionStorage', gridKey(module));
  const visible = useMemo(() => readColumns(module, colsRaw), [module, colsRaw]);
  const grid = useMemo(() => readGrid(gridRaw, keys), [gridRaw, keys]);

  return useMemo(() => {
    const columnOrder: ColumnOrderState = ['select', ...visible, ...keys.filter((k) => !visible.includes(k))];
    const columnVisibility: VisibilityState = Object.fromEntries(keys.map((k) => [k, visible.includes(k)]));
    // The name stays first, whatever moved.
    const saveVisible = (next: string[]) =>
      writeStored('localStorage', columnsKey(module), JSON.stringify(['name', ...next.filter((k) => k !== 'name')]));
    const saveGrid = (next: Grid) => writeStored('sessionStorage', gridKey(module), JSON.stringify(next));

    const onColumnVisibilityChange: OnChangeFn<VisibilityState> = (updater) => {
      const next = apply(updater, columnVisibility);
      // Columns still on keep their place; a column turned on goes at the end.
      const kept = visible.filter((k) => next[k] !== false);
      saveVisible([...kept, ...keys.filter((k) => next[k] === true && !kept.includes(k))]);
    };
    const onColumnOrderChange: OnChangeFn<ColumnOrderState> = (updater) => {
      saveVisible(apply(updater, columnOrder).filter((k) => visible.includes(k)));
    };
    const onColumnPinningChange: OnChangeFn<ColumnPinningState> = (updater) => {
      const next = apply(updater, grid.pinning);
      // The row select column stays first, so it pins along with any column pinned left.
      const left = (next.left ?? []).filter((k) => k !== 'select');
      saveGrid({ ...grid, pinning: { left: left.length ? ['select', ...left] : [], right: next.right ?? [] } });
    };
    const onColumnSizingChange: OnChangeFn<ColumnSizingState> = (updater) => {
      saveGrid({ ...grid, sizing: apply(updater, grid.sizing) });
    };

    return {
      columns,
      state: { columnOrder, columnVisibility, columnPinning: grid.pinning, columnSizing: grid.sizing },
      handlers: { onColumnVisibilityChange, onColumnOrderChange, onColumnPinningChange, onColumnSizingChange },
      /** Back to the module's default columns (`MODULES[module].columns`). */
      reset: () => writeStored('localStorage', columnsKey(module), null),
    };
  }, [module, keys, columns, visible, grid]);
}
