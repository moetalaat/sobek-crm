// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { PaginationState, RowSelectionState, SortingState, Table } from '@tanstack/react-table';
import { PencilLine, Plus, Rows3, Search, Settings2, SquareKanban, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader, CardHeading, CardTable, CardToolbar } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnVisibility } from '@/components/ui/data-grid-column-visibility';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Content } from '@/components/layouts/crm/components/content';
import { MODULES } from '@/lib/crmTypes';
import type { CrmRecord, Labels, ModuleKey } from '@/lib/crmTypes';
import { DEFAULT_SORT, PAGE_SIZES, boardField } from '@/app/crm/lib/list-state';
import type { ListSort, ListState } from '@/app/crm/lib/list-state';
import type { ListResult } from '@/app/crm/lib/list-query';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { countLabel } from '@/app/crm/lib/bulk';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { EmptyState } from '@/app/crm/components/common/empty-state';
import { notify } from '@/app/crm/components/common/notify';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { useShortcut } from '@/app/crm/components/shell/use-shortcut';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { BulkPill } from './bulk-pill';
import { useListColumns } from './list-columns';
import { ListFilters } from './list-filters';
import { MassUpdateDialog } from './mass-update-dialog';
import { RecordBoard } from './record-board';
import { useListUrl } from './use-list-url';

// A module's list page (C app/crm/companies/company-list.tsx): the page header, then (`header`, e.g. the offering
// stats) and the list. The list is the stage tabs, the toolbar (search, Filter and its chips; View Settings and the
// Table/Board switch) and either the data grid with paging or the board; under ticked rows floats the bulk pill.
// What is listed comes from the server (`loadList`); every change goes through the URL.

export type RecordListProps = {
  module: ModuleKey;
  state: ListState;
  result: ListResult;
  labels: Labels;
  /** Records in the niche scope, before search and filters. */
  inScope: number;
  /** The page size the URL leaves out (the cookie `crm_per`). */
  defaultSize: number;
  /** Shown under the page header, above the list, in the table and on the board (the offering stats). */
  header?: ReactNode;
};

const ALL_TAB = '__all__';
const NO_ROWS: RowSelectionState = {};

/** "New <single>" opens the record sheet; for messages it is Compose. */
function NewButton({ module, onClick }: { module: ModuleKey; onClick(): void }) {
  return (
    <Button size="sm" title="New (N)" onClick={onClick}>
      <Plus />
      {module === 'messages' ? 'New message' : `New ${MODULES[module].single}`}
    </Button>
  );
}

/** One tab per option of the board field, with its count after search and filters (blank at 0). */
function StageTabs({
  module,
  tab,
  counts,
  onTab,
}: {
  module: ModuleKey;
  tab: string | null;
  counts: Record<string, number>;
  onTab: (tab: string | null) => void;
}) {
  const field = boardField(module);
  if (!field) return null;
  // A grid, as CardTable is, so the scrolled tabs never widen the page.
  return (
    <Tabs className="grid" value={tab ?? ALL_TAB} onValueChange={(v) => onTab(v === ALL_TAB ? null : v)}>
      <ScrollArea>
        <TabsList
          variant="line"
          className="px-4 gap-6 bg-transparent [&_button]:border-b [&_button_svg]:size-4 [&_button]:text-secondary-foreground"
        >
          <TabsTrigger value={ALL_TAB}>
            All
            <Badge variant="secondary" size="xs">
              {counts.all ?? 0}
            </Badge>
          </TabsTrigger>
          {(field.options ?? []).map((option) => (
            <TabsTrigger key={option.v} value={option.v}>
              <OptionDot color={option.c} />
              {option.v}
              {counts[option.v] ? (
                <Badge variant="secondary" size="xs">
                  {counts[option.v]}
                </Badge>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </Tabs>
  );
}

/** The search, then `filters`; `tools` at the end. Declared outside RecordList, so a re-render never remounts the
 *  search box. On a phone the search has a row of its own. */
function ListToolbar({
  module,
  q,
  onSearch,
  filters,
  tools,
}: {
  module: ModuleKey;
  q: string;
  onSearch: (q: string) => void;
  filters: ReactNode;
  tools: ReactNode;
}) {
  const [text, setText] = useState(q);
  const input = useRef<HTMLInputElement>(null);
  // Follow the URL (Back, a link), except while typing: the box is ahead of the URL then.
  useEffect(() => {
    if (document.activeElement !== input.current) setText(q);
  }, [q]);
  useShortcut('/', () => input.current?.focus());

  const change = (value: string) => {
    setText(value);
    onSearch(value);
  };

  return (
    <CardHeader className="px-4 py-3">
      <CardHeading className="flex w-full md:w-auto flex-wrap items-center gap-2.5 space-y-0">
        <div className="relative w-full md:w-auto">
          <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            ref={input}
            variant="sm"
            placeholder={`Search ${MODULES[module].name.toLowerCase()}`}
            title="Search (/)"
            value={text}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              if (text) change('');
              e.currentTarget.blur();
            }}
            className="ps-9 w-full md:w-64"
          />
          {text ? (
            <Button
              mode="icon"
              variant="ghost"
              className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
              onClick={() => change('')}
              aria-label="Clear search"
            >
              <X />
            </Button>
          ) : null}
        </div>
        {filters}
      </CardHeading>
      <CardToolbar>{tools}</CardToolbar>
    </CardHeader>
  );
}

/** View Settings: the columns, and "Reset columns". */
function ColumnSettings({ table, onReset }: { table: Table<CrmRecord>; onReset: () => void }) {
  return (
    <DataGridColumnVisibility
      table={table}
      trigger={
        <Button size="sm" variant="outline">
          <Settings2 />
          View Settings
        </Button>
      }
      footer={
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onReset}>Reset columns</DropdownMenuItem>
        </>
      }
    />
  );
}

export function RecordList({ module, state, result, labels, inScope, defaultSize, header }: RecordListProps) {
  const def = MODULES[module];
  const plural = def.name.toLowerCase();
  const router = useRouter();
  // Paging and sorting build on the page the server showed (a page past the end comes back clamped).
  const current = useMemo(() => ({ ...state, page: result.page }), [state, result.page]);
  const url = useListUrl(module, current, defaultSize);
  const cols = useListColumns(module, labels);
  const sheet = useRecordSheet();
  const startNew = () => (module === 'messages' ? sheet.openCompose() : sheet.openNew(module));
  useShortcut('n', startNew);

  // The selection survives paging, sizes and sorting. It clears when what is listed changes, so a bulk action
  // never reaches rows the owner can't see; the ticks are dropped then, so going back can't bring them back.
  const scope = JSON.stringify([state.q, state.filters, state.system, state.tab, state.view]);
  const [selection, setSelection] = useState<{ scope: string; rows: RowSelectionState }>({ scope, rows: {} });
  if (selection.scope !== scope) setSelection({ scope, rows: {} });
  // Ticks also cover only what the list still matches, on any page: a record that left it (a mass update that moved
  // it out, a delete) loses its tick when the server's answer comes, and the pill and the open dialog count the rest.
  const rowSelection = useMemo(() => {
    const rows = selection.scope === scope ? selection.rows : NO_ROWS;
    const matches = new Set(result.ids);
    const kept = Object.entries(rows).filter(([id, on]) => on && matches.has(Number(id)));
    return kept.length === Object.keys(rows).length ? rows : Object.fromEntries(kept);
  }, [selection, scope, result.ids]);
  if (selection.scope === scope && rowSelection !== selection.rows) setSelection({ scope, rows: rowSelection });
  const ticked = useMemo(
    () =>
      Object.keys(rowSelection)
        .filter((id) => rowSelection[id])
        .map(Number),
    [rowSelection],
  );
  const untick = () => setSelection((prev) => ({ scope: prev.scope, rows: {} }));
  const [massUpdate, setMassUpdate] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const deleteTicked = async () => {
    const ids = ticked;
    const ok = await confirm({ title: `Delete ${countLabel(module, ids.length)}`, action: 'Delete', destructive: true });
    if (!ok) return;
    const res = await jsonFetch('/api/crm/records', { method: 'PATCH', json: { ids, delete: true } });
    if (!res.ok || res.errors.length) {
      notify.error(errorText(res.errors, "Couldn't delete"));
      // Some may have gone even so (or only the reply was lost): the list shows what is left.
      router.refresh();
      return;
    }
    untick();
    router.refresh();
  };

  const sorting = useMemo<SortingState>(() => [{ id: state.sort.key, desc: state.sort.dir === 'desc' }], [state.sort]);
  const pagination = useMemo<PaginationState>(() => ({ pageIndex: result.page - 1, pageSize: state.size }), [result.page, state.size]);

  const table = useReactTable({
    columns: cols.columns,
    data: result.rows,
    getRowId: (r) => String(r.id),
    pageCount: result.pages,
    state: { pagination, sorting, rowSelection, ...cols.state },
    columnResizeMode: 'onChange',
    enableRowSelection: true,
    manualPagination: true,
    manualSorting: true,
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater;
      if (next.pageSize !== pagination.pageSize) url.set({ size: next.pageSize });
      else if (next.pageIndex !== pagination.pageIndex) url.set({ page: next.pageIndex + 1 });
    },
    onSortingChange: (updater) => {
      const next = (typeof updater === 'function' ? updater(sorting) : updater)[0];
      // Picking the sort already ticked clears it: back to newest first.
      const sort: ListSort = next ? { key: next.id, dir: next.desc ? 'desc' : 'asc' } : { ...DEFAULT_SORT };
      url.set({ sort });
    },
    onRowSelectionChange: (updater) =>
      setSelection((prev) => {
        const rows = prev.scope === scope ? prev.rows : NO_ROWS;
        return { scope, rows: typeof updater === 'function' ? updater(rows) : updater };
      }),
    ...cols.handlers,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <>
      <PageHeader icon={MODULE_ICONS[module]} title={def.name} count={inScope}>
        <NewButton module={module} onClick={startNew} />
      </PageHeader>
      <Content className="block py-0">
        {header}
        {inScope === 0 ? (
          <div className="container-fluid py-5">
            <EmptyState title={`No ${plural} yet`} action={<NewButton module={module} onClick={startNew} />} />
          </div>
        ) : (
          <DataGrid
            table={table}
            recordCount={result.total}
            onRowClick={(r: CrmRecord) => router.push(`/crm/${module}/${r.id}`)}
            emptyMessage={
              // Centred in the part of the table in view (a sticky inset is a share of the scrolled box), not in
              // the whole width, which is off screen on a phone.
              <div className="sticky start-1/2 w-fit -translate-x-1/2 rtl:translate-x-1/2">No {plural} match</div>
            }
            tableClassNames={{ bodyRow: 'group/row' }}
            tableLayout={{
              columnsPinnable: true,
              columnsResizable: true,
              columnsMovable: true,
              columnsVisibility: true,
            }}
          >
            {state.view === 'table' ? (
              <StageTabs module={module} tab={state.tab} counts={result.tabCounts} onTab={(tab) => url.set({ tab })} />
            ) : null}
            <Card className="border-none shadow-none">
              <ListToolbar
                module={module}
                q={state.q}
                onSearch={(q) => url.set({ q })}
                filters={
                  <ListFilters
                    module={module}
                    filters={state.filters}
                    system={state.system}
                    counts={result.optionCounts}
                    onChange={(patch) => url.set(patch)}
                  />
                }
                tools={
                  <>
                    {state.view === 'table' ? <ColumnSettings table={table} onReset={cols.reset} /> : null}
                    {boardField(module) ? (
                      <ToggleGroup
                        type="single"
                        variant="outline"
                        size="sm"
                        value={state.view}
                        onValueChange={(view) => view && url.set({ view: view as ListState['view'] })}
                      >
                        <ToggleGroupItem value="table" className="px-2">
                          <Rows3 />
                          Table
                        </ToggleGroupItem>
                        <ToggleGroupItem value="board" className="px-2">
                          <SquareKanban />
                          Board
                        </ToggleGroupItem>
                      </ToggleGroup>
                    ) : null}
                  </>
                }
              />
              {state.view === 'board' ? (
                <RecordBoard module={module} rows={result.rows} labels={labels} />
              ) : (
                <>
                  <CardTable>
                    <ScrollArea>
                      <DataGridTable />
                      <ScrollBar orientation="horizontal" />
                    </ScrollArea>
                  </CardTable>
                  {result.total ? (
                    <CardFooter className="px-4 py-0">
                      <DataGridPagination className="py-1" sizes={PAGE_SIZES} />
                    </CardFooter>
                  ) : null}
                </>
              )}
            </Card>
            {state.view === 'table' && ticked.length ? (
              <BulkPill count={ticked.length} onClear={untick}>
                <Button variant="ghost" size="sm" onClick={() => setMassUpdate(true)}>
                  <PencilLine />
                  Update field
                </Button>
                <Button variant="ghost" size="sm" onClick={deleteTicked}>
                  <Trash2 />
                  Delete
                </Button>
              </BulkPill>
            ) : null}
          </DataGrid>
        )}
      </Content>
      <MassUpdateDialog module={module} ids={ticked} open={massUpdate} onOpenChange={setMassUpdate} onDone={untick} />
      {confirmDialog}
    </>
  );
}
