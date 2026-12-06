// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronsUpDown, Kanban, Search, Telescope, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonArrow } from '@/components/ui/button';
import { Card, CardHeader, CardHeading } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Content } from '@/components/layouts/crm/components/content';
import type { RecordDetail } from '@/lib/crmTypes';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import type { BoardColumn } from '@/app/crm/lib/board';
import {
  OPTIONAL_COLUMNS,
  PIPELINE_STATUSES,
  cityOptions,
  dropCheck,
  filterCards,
  readShow,
  tagCounts,
  visibleColumns,
  writeShow,
} from '@/app/crm/lib/pipeline';
import type { PipeCard } from '@/app/crm/lib/pipeline';
import { BoardView } from '@/app/crm/components/common/board-view';
import { notify } from '@/app/crm/components/common/notify';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { LeadSheet, cardPatch } from './lead-sheet';
import { PipelineCard } from './pipeline-card';

// The pipeline (checklist D1): the leads in a column per status, in the Metronic kanban. Filters narrow the cards,
// a drop saves the new status (Ready to pitch needs an offering), and a click opens the lead sheet.

const ALL_CITIES = '__all__';

/** The browser's storage, or null where it is blocked. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function ColumnHead({ column }: { column: BoardColumn }) {
  return (
    <div className="flex items-center justify-between gap-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <OptionDot color={column.color} />
          <span className="truncate font-semibold text-sm">{column.label}</span>
        </span>
        <Badge variant="secondary" className="text-xs">
          {column.ids.length}
        </Badge>
      </div>
    </div>
  );
}

function TagsFilter({ tags, picked, onChange }: { tags: { tag: string; count: number }[]; picked: string[]; onChange(next: string[]): void }) {
  const toggle = (tag: string) => onChange(picked.includes(tag) ? picked.filter((t) => t !== tag) : [...picked, tag]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          Tags
          {picked.length ? (
            <Badge variant="primary" size="xs">
              {picked.length}
            </Badge>
          ) : null}
          <ButtonArrow />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a tag" />
          <CommandList>
            <CommandEmpty>No tag found.</CommandEmpty>
            <CommandGroup>
              {tags.map(({ tag, count }) => (
                <CommandItem key={tag} value={tag} aria-checked={picked.includes(tag)} onSelect={() => toggle(tag)} className="flex items-center gap-2.5">
                  <Checkbox checked={picked.includes(tag)} tabIndex={-1} aria-hidden className="pointer-events-none" />
                  <span className="grow flex min-w-0 items-center justify-between gap-1.5">
                    <span className="truncate text-sm">{tag}</span>
                    <span className="text-sm text-foreground">{count}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            {picked.length ? (
              <>
                <CommandSeparator alwaysRender />
                <CommandGroup forceMount>
                  <CommandItem forceMount value="clear-tags" onSelect={() => onChange([])} className="justify-center text-center">
                    Clear
                  </CommandItem>
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function PipelineView({ cards: initial, waReady }: { cards: PipeCard[]; waReady: boolean }) {
  const router = useRouter();
  // The server's cards, with the saves not yet refreshed; new cards from the server replace them.
  const [cards, setCards] = useState(initial);
  const [shown, setShown] = useState(initial);
  if (shown !== initial) {
    setShown(initial);
    setCards(initial);
  }
  const [q, setQ] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [city, setCity] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  // The optional columns ticked: read after mount, so the server's page and the first render agree.
  const [show, setShow] = useState<string[]>([]);
  useEffect(() => setShow(readShow(storage())), []);

  const toggleColumn = (status: string, on: boolean) => {
    const next = on ? [...show, status] : show.filter((s) => s !== status);
    setShow(next);
    writeShow(storage(), next);
  };

  const patch = useCallback((id: number, change: Partial<PipeCard>) => {
    setCards((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)));
  }, []);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const filtered = useMemo(() => filterCards(cards, { q, tags, city }), [cards, q, tags, city]);
  const columns = useMemo<BoardColumn[]>(
    () =>
      visibleColumns(show).map((status) => ({
        value: status,
        label: status,
        color: PIPELINE_STATUSES.find((o) => o.v === status)?.c ?? null,
        ids: filtered
          .filter((c) => c.status === status)
          .sort((a, b) => b.updatedAt - a.updatedAt || b.id - a.id)
          .map((c) => c.id),
        sum: null,
      })),
    [filtered, show],
  );
  const total = columns.reduce((n, c) => n + c.ids.length, 0);
  const tagList = useMemo(() => tagCounts(cards), [cards]);
  const cities = useMemo(() => cityOptions(cards), [cards]);
  const optionalCount = (status: string) => filtered.filter((c) => c.status === status).length;

  const refuse = (id: number, to: string | null) => {
    const c = byId.get(id);
    if (!c || to === null) return null;
    const check = dropCheck(c, to);
    return check.ok ? null : check.reason;
  };

  const move = async (id: number, to: string | null) => {
    const c = byId.get(id);
    if (!c || to === null) return null;
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}`, { method: 'PATCH', json: { data: { status: to } } });
    if (!res.ok || !res.data) return errorText(res.errors, "Couldn't move it");
    notify.success(`${c.name} moved to ${to}`);
    patch(id, cardPatch(res.data));
    router.refresh();
    return null;
  };

  return (
    <>
      <PageHeader icon={Kanban} title="Pipeline" count={total}>
        <Button size="sm" asChild>
          <Link href="/crm/find">
            <Telescope />
            Find businesses
          </Link>
        </Button>
      </PageHeader>
      <Content className="block py-0">
        <Card className="border-none shadow-none">
          <CardHeader className="px-4 py-3">
            <CardHeading className="flex w-full flex-wrap items-center gap-2.5 space-y-0">
              <div className="relative w-full md:w-auto">
                <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                <Input
                  variant="sm"
                  placeholder="Search leads"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="ps-9 w-full md:w-64"
                />
                {q ? (
                  <Button
                    mode="icon"
                    variant="ghost"
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
                    onClick={() => setQ('')}
                    aria-label="Clear search"
                  >
                    <X />
                  </Button>
                ) : null}
              </div>
              <TagsFilter tags={tagList} picked={tags} onChange={setTags} />
              <Select value={city ?? ALL_CITIES} onValueChange={(v) => setCity(v === ALL_CITIES ? null : v)}>
                <SelectTrigger size="sm" className="w-auto min-w-36 max-w-full" aria-label="City">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CITIES}>All cities</SelectItem>
                  {cities.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <ChevronsUpDown />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-44">
                  {OPTIONAL_COLUMNS.map((status) => (
                    <DropdownMenuCheckboxItem
                      key={status}
                      checked={show.includes(status)}
                      onCheckedChange={(on) => toggleColumn(status, on === true)}
                      // The menu stays open, so several columns can be ticked in one go.
                      onSelect={(e) => e.preventDefault()}
                    >
                      <span className="grow">{status}</span>
                      <span className="ms-3 text-xs text-muted-foreground tabular-nums">{optionalCount(status)}</span>
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </CardHeading>
          </CardHeader>
          <BoardView
            columns={columns}
            head={(column) => <ColumnHead column={column} />}
            card={(id) => {
              const c = byId.get(id);
              return c ? <PipelineCard card={c} onOpen={setOpen} /> : null;
            }}
            refuse={refuse}
            onMove={move}
          />
        </Card>
      </Content>
      {open !== null ? (
        <LeadSheet key={open} id={open} name={byId.get(open)?.name ?? ''} waReady={waReady} onClose={() => setOpen(null)} onChange={patch} />
      ) : null}
    </>
  );
}
