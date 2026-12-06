// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { display, fieldOf, fieldsOf } from '@/lib/crmTypes';
import type { CrmRecord, Field, Labels, ModuleKey } from '@/lib/crmTypes';
import { boardField } from '@/app/crm/lib/list-state';
import type { ListFilter, ListSort, ListState, SystemFilter } from '@/app/crm/lib/list-state';

// A module list's query, run on the server over the records in the niche scope: search, system and field filters,
// the stage tab, sort and paging, plus the counts the tabs and the filter lists show.

export type ListResult = {
  rows: CrmRecord[];
  /** Every match's id, on every page, in list order: the rows a tick may cover. */
  ids: number[];
  total: number;
  page: number;
  pages: number;
  /** `all` and each board option with records, after search and filters but not the tab. */
  tabCounts: Record<string, number>;
  /** Per select field, each option with records ('' for Empty), after search and system filters only. */
  optionCounts: Record<string, Record<string, number>>;
};

export type QueryContext = { module: ModuleKey; labels: Labels; touched: Set<number>; now: number };

const WEEK = 7 * 24 * 60 * 60 * 1000;
const DAY_PREFIX = /^\d{4}-\d{2}-\d{2}/;

const isEmpty = (v: unknown) => v === null || v === undefined || String(v).trim() === '';

/** The name and every field as displayed (lookups by linked name), one per line so a match can't span two. */
function searchText(r: CrmRecord, fields: Field[], labels: Labels): string {
  return [r.name, ...fields.map((f) => display(f, r.data[f.key], labels))].join('\n').toLowerCase();
}

function inSystem(r: CrmRecord, filter: SystemFilter, ctx: QueryContext): boolean {
  switch (filter) {
    case 'touched':
      return ctx.touched.has(r.id);
    case 'untouched':
      return !ctx.touched.has(r.id);
    case 'created7':
      return r.createdAt >= ctx.now - WEEK;
    case 'modified7':
      return r.updatedAt >= ctx.now - WEEK;
  }
}

/** One field filter. A value op without a usable value adds no constraint; with one, empty records fail. */
function passes(r: CrmRecord, filter: ListFilter, field: Field, labels: Labels): boolean {
  const raw = r.data[filter.key];
  const empty = isEmpty(raw);
  if (filter.op === 'empty') return empty;
  if (filter.op === 'notEmpty') return !empty;
  if (filter.op === 'in') return !filter.values?.length || filter.values.includes(empty ? '' : String(raw));

  const value = (filter.value ?? '').trim();
  if (!value) return true;
  if (filter.op === 'before' || filter.op === 'after' || filter.op === 'on') {
    if (!DAY_PREFIX.test(value)) return true;
    if (empty) return false;
    const day = String(raw).slice(0, 10);
    const want = value.slice(0, 10);
    return filter.op === 'before' ? day < want : filter.op === 'after' ? day > want : day === want;
  }
  if (filter.op === 'eq' || filter.op === 'gt' || filter.op === 'lt') {
    const want = Number(value);
    if (!Number.isFinite(want)) return true;
    const n = Number(raw);
    if (empty || !Number.isFinite(n)) return false;
    return filter.op === 'eq' ? n === want : filter.op === 'gt' ? n > want : n < want;
  }
  if (empty) return false;
  // Text ops: the displayed value (lookups by linked name), except tags, which match the stored string.
  const text = (field.type === 'tags' ? String(raw) : display(field, raw, labels)).toLowerCase();
  const want = value.toLowerCase();
  return filter.op === 'is' ? text === want : text.includes(want);
}

/** Records per option of a select field ('' for Empty); options with none are left out. */
function countOptions(records: CrmRecord[], field: Field): Record<string, number> {
  const options = new Set((field.options ?? []).map((o) => o.v));
  const counts: Record<string, number> = {};
  for (const r of records) {
    const raw = r.data[field.key];
    const key = isEmpty(raw) ? '' : String(raw);
    if (key === '' || options.has(key)) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

type SortValue = string | number | null;

/** What a record sorts by; null for an empty value. */
function sortValue(r: CrmRecord, key: string, module: ModuleKey, labels: Labels): SortValue {
  if (key === 'name') return r.name.trim() ? r.name.toLowerCase() : null;
  if (key === 'createdAt') return r.createdAt;
  if (key === 'updatedAt') return r.updatedAt;
  const field = fieldOf(module, key);
  const raw = r.data[key];
  if (!field || isEmpty(raw)) return null;
  switch (field.type) {
    case 'number':
    case 'currency': {
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    case 'select': {
      const options = field.options ?? [];
      const i = options.findIndex((o) => o.v === raw);
      return i >= 0 ? i : options.length;
    }
    case 'lookup':
      return labels[Number(raw)]?.name.toLowerCase() || null;
    case 'date':
    case 'datetime':
      return String(raw);
    default:
      return display(field, raw, labels).toLowerCase();
  }
}

function compare(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Sorted by the column; empty values last either way; ties newest id first. */
function sortRecords(records: CrmRecord[], sort: ListSort, module: ModuleKey, labels: Labels): CrmRecord[] {
  const dir = sort.dir === 'asc' ? 1 : -1;
  return records
    .map((r) => ({ r, v: sortValue(r, sort.key, module, labels) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) {
        if (a.v !== b.v) return a.v === null ? 1 : -1;
      } else {
        const c = compare(a.v, b.v);
        if (c) return c * dir;
      }
      return b.r.id - a.r.id;
    })
    .map((x) => x.r);
}

export function queryRecords(records: CrmRecord[], state: ListState, ctx: QueryContext): ListResult {
  const { module, labels } = ctx;
  const fields = fieldsOf(module);
  const q = state.q.trim().toLowerCase();

  const searched = records.filter(
    (r) => (!q || searchText(r, fields, labels).includes(q)) && state.system.every((s) => inSystem(r, s, ctx)),
  );
  const optionCounts: Record<string, Record<string, number>> = {};
  for (const f of fields) if (f.type === 'select') optionCounts[f.key] = countOptions(searched, f);

  const filtered = searched.filter((r) =>
    state.filters.every((filter) => {
      const field = fieldOf(module, filter.key);
      return !field || passes(r, filter, field, labels);
    }),
  );

  const board = boardField(module);
  const tabCounts: Record<string, number> = { all: filtered.length };
  if (board) for (const [option, n] of Object.entries(countOptions(filtered, board))) if (option) tabCounts[option] = n;

  if (state.view === 'board') {
    const rows = sortRecords(filtered, state.sort, module, labels);
    return { rows, ids: rows.map((r) => r.id), total: rows.length, page: 1, pages: 1, tabCounts, optionCounts };
  }
  const tabbed = board && state.tab !== null ? filtered.filter((r) => r.data[board.key] === state.tab) : filtered;
  const sorted = sortRecords(tabbed, state.sort, module, labels);
  const pages = Math.max(1, Math.ceil(sorted.length / state.size));
  const page = Math.min(Math.max(1, state.page), pages);
  return {
    rows: sorted.slice((page - 1) * state.size, page * state.size),
    ids: sorted.map((r) => r.id),
    total: sorted.length,
    page,
    pages,
    tabCounts,
    optionCounts,
  };
}
