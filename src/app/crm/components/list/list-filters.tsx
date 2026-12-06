// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Filter } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandCheck,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { fmtDate } from '@/lib/crmTypes';
import type { Field, ModuleKey } from '@/lib/crmTypes';
import { OPS_BY_TYPE, OP_LABELS, filterableFields } from '@/app/crm/lib/list-state';
import type { FilterOp, ListFilter, SystemFilter } from '@/app/crm/lib/list-state';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { DateInput } from '@/app/crm/components/sheet/date-input';

// A list's filters (checklist B5), in C app/crm/companies/company-list.tsx's filter Popover + Command look: the
// Filter button (with a count) lists the system filters and the fields; a picked field becomes a chip in the
// toolbar, which opens its own popover. Every filter combines with AND. The URL holds the filters that narrow the
// list; a chip that doesn't narrow anything yet (a field just picked, a value cleared) stays here until it does.

const SYSTEM: { key: SystemFilter; label: string }[] = [
  { key: 'touched', label: 'Touched records' },
  { key: 'untouched', label: 'Untouched records' },
  { key: 'created7', label: 'Created in last 7 days' },
  { key: 'modified7', label: 'Modified in last 7 days' },
];

const DAY = /^\d{4}-\d{2}-\d{2}/;
/** cmdk's value for the Empty option, which can't be ''. */
const EMPTY = '__empty__';

const hasValue = (op: FilterOp) => op !== 'empty' && op !== 'notEmpty' && op !== 'in';
const isDay = (op: FilterOp) => op === 'before' || op === 'after' || op === 'on';

/** Whether a filter narrows the list, as the server reads it (`passes` in list-query.ts). */
function narrows(f: ListFilter): boolean {
  if (f.op === 'in') return !!f.values?.length;
  if (!hasValue(f.op)) return true;
  const value = (f.value ?? '').trim();
  if (!value) return false;
  if (isDay(f.op)) return DAY.test(value);
  if (f.op === 'eq' || f.op === 'gt' || f.op === 'lt') return Number.isFinite(Number(value));
  return true;
}

/** What a chip says after its label: "New, Replied", "contains a", "is empty"; "any" until it narrows. */
function summary(f: ListFilter): string {
  if (f.op === 'in') return f.values?.length ? f.values.map((v) => v || 'Empty').join(', ') : 'any';
  if (!hasValue(f.op)) return OP_LABELS[f.op];
  if (!narrows(f)) return 'any';
  const value = (f.value ?? '').trim();
  return `${OP_LABELS[f.op]} ${isDay(f.op) ? fmtDate(value.slice(0, 10)) : value}`;
}

/** A field's chip as it starts: nothing ticked, or its first op with no value. */
const start = (field: Field): ListFilter =>
  field.type === 'select' ? { key: field.key, op: 'in', values: [] } : { key: field.key, op: OPS_BY_TYPE[field.type][0], value: '' };

/** "Find a field" and "Find an option" match the label anywhere in it. */
const byLabel = (value: string, search: string, keywords?: string[]) =>
  (keywords?.length ? keywords.join(' ') : value).toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;

type ChipProps = {
  field: Field;
  filter: ListFilter;
  /** Records per option ('' for Empty), for a select field. */
  counts: Record<string, number>;
  open: boolean;
  onOpenChange(open: boolean): void;
  onChange(filter: ListFilter): void;
  onRemove(): void;
};

/** A select field's chip: a checkbox per option with its colour and count, then Empty. */
function OptionsPopover({ field, filter, counts, onChange, onRemove }: ChipProps) {
  const values = filter.values ?? [];
  const options = [...(field.options ?? []).map((o) => ({ value: o.v, label: o.v, color: o.c })), { value: '', label: 'Empty', color: null }];
  const toggle = (value: string) => {
    const next = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
    // In the options' order with Empty last, as the URL keeps them.
    onChange({ key: field.key, op: 'in', values: options.map((o) => o.value).filter((v) => next.includes(v)) });
  };
  return (
    <PopoverContent className="w-56 p-0" align="start">
      <Command filter={byLabel}>
        <CommandInput placeholder="Find an option" />
        <CommandList>
          <CommandEmpty>No option found.</CommandEmpty>
          <CommandGroup>
            {options.map((o) => (
              <CommandItem
                key={o.value || EMPTY}
                value={o.value || EMPTY}
                keywords={[o.label]}
                aria-checked={values.includes(o.value)}
                onSelect={() => toggle(o.value)}
                className="flex items-center gap-2.5"
              >
                <Checkbox checked={values.includes(o.value)} tabIndex={-1} aria-hidden className="pointer-events-none" />
                <span className="grow flex min-w-0 items-center justify-between gap-1.5">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    {o.value ? <OptionDot color={o.color} /> : null}
                    <span className={cn('truncate text-sm', o.value ? 'text-foreground' : 'text-muted-foreground')}>{o.label}</span>
                  </span>
                  <span className="text-sm text-foreground">{counts[o.value] || ''}</span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator alwaysRender />
          <CommandGroup forceMount>
            <CommandItem forceMount value="remove" onSelect={onRemove} className="justify-center text-center">
              Remove filter
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  );
}

/** Any other field's chip: its condition and, for the conditions that take one, a value. */
function ValuePopover({ field, filter, onOpenChange, onChange, onRemove }: ChipProps) {
  const date = field.type === 'date' || field.type === 'datetime';
  // The value as typed; it reaches the URL 250 ms after the last key. Dates go at once.
  const [text, setText] = useState(filter.value ?? '');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ filter, onChange });
  useEffect(() => {
    latest.current = { filter, onChange };
  });
  // Follow the URL (Back, Clear) unless typing is still on its way to it.
  useEffect(() => {
    if (timer.current === undefined) setText(filter.value ?? '');
  }, [filter.value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const send = (value: string) => {
    clearTimeout(timer.current);
    timer.current = undefined;
    latest.current.onChange({ ...latest.current.filter, value });
  };
  const type = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send(value), 250);
  };
  const setOp = (op: FilterOp) => {
    clearTimeout(timer.current);
    timer.current = undefined;
    onChange(hasValue(op) ? { key: field.key, op, value: text } : { key: field.key, op });
  };

  return (
    <PopoverContent className="w-64 p-0" align="start">
      <div className="flex flex-col gap-2.5 p-3">
        <Select value={filter.op} onValueChange={(op) => setOp(op as FilterOp)}>
          <SelectTrigger size="sm" aria-label={`${field.label} condition`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPS_BY_TYPE[field.type].map((op) =>
              op === 'in' ? null : (
                <SelectItem key={op} value={op}>
                  {OP_LABELS[op]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        {!hasValue(filter.op) ? null : date ? (
          <DateInput
            autoFocus
            value={DAY.test(text) ? text.slice(0, 10) : ''}
            onChange={(value) => {
              setText(value);
              send(value);
            }}
          />
        ) : (
          <Input
            autoFocus
            variant="sm"
            type={field.type === 'number' || field.type === 'currency' ? 'number' : 'text'}
            aria-label={`${field.label} value`}
            placeholder="Value"
            value={text}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              send(text);
              onOpenChange(false);
            }}
          />
        )}
      </div>
      <Separator />
      <div className="p-1.5">
        <Button variant="ghost" size="sm" className="w-full" onClick={onRemove}>
          Remove filter
        </Button>
      </div>
    </PopoverContent>
  );
}

function FilterChip(props: ChipProps) {
  const { field, filter, open, onOpenChange } = props;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="max-w-full">
          <span className="truncate">
            {field.label}: {summary(filter)}
          </span>
        </Button>
      </PopoverTrigger>
      {field.type === 'select' ? <OptionsPopover {...props} /> : <ValuePopover {...props} />}
    </Popover>
  );
}

type Patch = { filters?: ListFilter[]; system?: SystemFilter[] };

export function ListFilters({
  module,
  filters,
  system,
  counts,
  onChange,
}: {
  module: ModuleKey;
  /** The URL's field filters and system filters. */
  filters: ListFilter[];
  system: SystemFilter[];
  /** Per select field, records per option ('' for Empty). */
  counts: Record<string, Record<string, number>>;
  /** Puts a change in the URL. */
  onChange(patch: Patch): void;
}) {
  const fields = useMemo(() => filterableFields(module), [module]);
  const byKey = useMemo(() => new Map(fields.map((f, i) => [f.key, { field: f, at: i }])), [fields]);
  const ordered = (list: ListFilter[]) =>
    list.filter((f) => byKey.has(f.key)).sort((a, b) => byKey.get(a.key)!.at - byKey.get(b.key)!.at);

  // Chips that narrow nothing yet; the URL doesn't hold them.
  const [drafts, setDrafts] = useState<ListFilter[]>([]);
  // A change the server hasn't answered yet, so ticks and chips follow at once. The next URL replaces it.
  const [pending, setPending] = useState<{ base: [ListFilter[], SystemFilter[]]; chips: ListFilter[]; system: SystemFilter[] } | null>(null);
  const live = pending && pending.base[0] === filters && pending.base[1] === system ? pending : null;
  if (pending && !live) setPending(null);

  const chips = live?.chips ?? ordered([...filters, ...drafts.filter((d) => !filters.some((f) => f.key === d.key))]);
  const sys = live?.system ?? system;
  const count = sys.length + chips.filter(narrows).length;

  const [menu, setMenu] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // A picked field's chip takes the focus, so the closing menu mustn't hand it back to the Filter button.
  const keepFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  const commit = (next: ListFilter[], nextSystem: SystemFilter[]) => {
    const list = ordered(next);
    setPending({ base: [filters, system], chips: list, system: nextSystem });
    setDrafts(list.filter((f) => !narrows(f)));
    const patch: Patch = {};
    const narrowing = list.filter(narrows);
    if (JSON.stringify(narrowing) !== JSON.stringify(chips.filter(narrows))) patch.filters = narrowing;
    if (nextSystem.join() !== sys.join()) patch.system = nextSystem;
    if (patch.filters || patch.system) onChange(patch);
  };

  const toggle = (key: SystemFilter) => {
    const next = new Set(sys);
    if (next.has(key)) next.delete(key);
    else {
      next.add(key);
      // Touched and untouched exclude each other.
      if (key === 'touched') next.delete('untouched');
      if (key === 'untouched') next.delete('touched');
    }
    commit(chips, SYSTEM.map((s) => s.key).filter((k) => next.has(k)));
  };

  const pick = (field: Field) => {
    keepFocus.current = true;
    setMenu(false);
    if (!chips.some((c) => c.key === field.key)) commit([...chips, start(field)], sys);
    setOpenKey(field.key);
  };

  const clear = () => {
    setMenu(false);
    setOpenKey(null);
    commit([], []);
  };

  return (
    <>
      <Popover open={menu} onOpenChange={setMenu}>
        <PopoverTrigger asChild>
          <Button ref={button} size="sm" variant="outline">
            <Filter className="size-3.5" />
            Filter
            {count ? (
              <Badge size="sm" variant="outline">
                {count}
              </Badge>
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-56 p-0"
          align="start"
          onCloseAutoFocus={(e) => {
            if (!keepFocus.current) return;
            keepFocus.current = false;
            e.preventDefault();
          }}
        >
          <Command filter={byLabel}>
            <CommandInput placeholder="Find a field" />
            <CommandList>
              <CommandEmpty>No field found.</CommandEmpty>
              <CommandGroup heading="Records">
                {SYSTEM.map((s) => (
                  <CommandItem key={s.key} value={s.key} keywords={[s.label]} onSelect={() => toggle(s.key)}>
                    {s.label}
                    {sys.includes(s.key) ? <CommandCheck /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Fields">
                {fields.map((f) => (
                  <CommandItem key={f.key} value={`field:${f.key}`} keywords={[f.label]} onSelect={() => pick(f)}>
                    {f.label}
                  </CommandItem>
                ))}
              </CommandGroup>
              {chips.length || sys.length ? (
                <>
                  <CommandSeparator alwaysRender />
                  <CommandGroup forceMount>
                    <CommandItem forceMount value="clear" onSelect={clear} className="justify-center text-center">
                      Clear
                    </CommandItem>
                  </CommandGroup>
                </>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {chips.map((chip) => {
        const field = byKey.get(chip.key)?.field;
        if (!field) return null;
        return (
          <FilterChip
            key={chip.key}
            field={field}
            filter={chip}
            counts={counts[chip.key] ?? {}}
            open={openKey === chip.key}
            onOpenChange={(open) => setOpenKey(open ? chip.key : null)}
            onChange={(next) => commit(chips.map((c) => (c.key === next.key ? next : c)), sys)}
            onRemove={() => {
              setOpenKey(null);
              commit(
                chips.filter((c) => c.key !== chip.key),
                sys,
              );
              // The chip goes with its popover; the focus goes back to the Filter button.
              requestAnimationFrame(() => button.current?.focus());
            }}
          />
        );
      })}
    </>
  );
}
