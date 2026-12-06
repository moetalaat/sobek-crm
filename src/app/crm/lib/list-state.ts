// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { MODULES, fieldOf, fieldsOf } from '@/lib/crmTypes';
import type { Field, FieldType, ModuleKey } from '@/lib/crmTypes';

// A module list's state. The URL is its source of truth (search, filters, sort, page, size, tab, view); the page
// size the URL leaves out comes from the cookie `crm_per`. Columns are kept per browser in localStorage.
//
// The URL:
//   q=<text>
//   f.<key>=<op>:<value>, f.<key>=empty, f.<key>=notEmpty, f.<key>=in:<a>|<b> ("(empty)" stands for Empty)
//   sys=touched,created7 (touched and untouched exclude each other)
//   sort=<key> or sort=-<key> (default -createdAt), page=<n> (from 1), size=<n>, v=<option> (stage tab), view=kanban
// Bad input is dropped, never an error.

export const PAGE_SIZES = [5, 10, 25, 50, 100, 200];
export const DEFAULT_SIZE = 50;

export type FilterOp = 'contains' | 'is' | 'empty' | 'notEmpty' | 'before' | 'after' | 'on' | 'eq' | 'gt' | 'lt' | 'in';
export type ListFilter = { key: string; op: FilterOp; value?: string; values?: string[] };
export type SystemFilter = 'touched' | 'untouched' | 'created7' | 'modified7';
export type ListSort = { key: string; dir: 'asc' | 'desc' };
export type ListState = {
  q: string;
  filters: ListFilter[];
  system: SystemFilter[];
  sort: ListSort;
  page: number;
  size: number;
  tab: string | null;
  view: 'table' | 'board';
};
export type SearchParams = Record<string, string | string[] | undefined>;

export const OPS_BY_TYPE: Record<FieldType, FilterOp[]> = {
  text: ['contains', 'is', 'empty', 'notEmpty'],
  email: ['contains', 'is', 'empty', 'notEmpty'],
  phone: ['contains', 'is', 'empty', 'notEmpty'],
  url: ['contains', 'is', 'empty', 'notEmpty'],
  lookup: ['contains', 'is', 'empty', 'notEmpty'],
  tags: ['contains', 'is', 'empty', 'notEmpty'],
  textarea: ['contains', 'is', 'empty', 'notEmpty'],
  select: ['in'],
  date: ['before', 'after', 'on', 'empty', 'notEmpty'],
  datetime: ['before', 'after', 'on', 'empty', 'notEmpty'],
  number: ['eq', 'gt', 'lt', 'empty', 'notEmpty'],
  currency: ['eq', 'gt', 'lt', 'empty', 'notEmpty'],
};

/** How an op reads in a filter chip. A select filter (`in`) lists its values instead. */
export const OP_LABELS: Record<Exclude<FilterOp, 'in'>, string> = {
  contains: 'contains',
  is: 'is',
  empty: 'is empty',
  notEmpty: 'is not empty',
  before: 'is before',
  after: 'is after',
  on: 'is on',
  eq: '=',
  gt: '>',
  lt: '<',
};

export const DEFAULT_SORT: ListSort = { key: 'createdAt', dir: 'desc' };

/** The URL token for Empty in a select filter. */
const EMPTY_TOKEN = '(empty)';

/** Every field a list can filter on: all but the textareas, plus the description. */
export const filterableFields = (module: ModuleKey): Field[] =>
  fieldsOf(module).filter((f) => f.type !== 'textarea' || f.key === 'description');

/** Every column a list can show: the name, the non-textarea fields in section order (a field keyed `name` is the
 *  name column already), then Created and Modified. These are also the keys a list can sort by. */
export const columnKeys = (module: ModuleKey): string[] => [
  'name',
  ...fieldsOf(module)
    .filter((f) => f.type !== 'textarea' && f.key !== 'name')
    .map((f) => f.key),
  'createdAt',
  'updatedAt',
];

/** The select field the stage tabs and the board group by, for modules that have one. */
export function boardField(module: ModuleKey): Field | undefined {
  const key = MODULES[module].kanban;
  return key ? fieldOf(module, key) : undefined;
}

/** localStorage key of a module's columns: the visible column keys, in order. */
export const columnsKey = (module: ModuleKey) => `crm.cols.${module}`;

/** The visible columns from what localStorage holds: the saved keys the module still has (name always first), else
 *  the module's defaults. */
export function readColumns(module: ModuleKey, raw: string | null): string[] {
  const known = columnKeys(module);
  let saved: unknown = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const keys = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string' && known.includes(k)) : [];
  const visible = keys.length ? keys : MODULES[module].columns.filter((k) => known.includes(k));
  return ['name', ...new Set(visible.filter((k) => k !== 'name'))];
}

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

function parseFilter(field: Field, raw: string): ListFilter | null {
  const colon = raw.indexOf(':');
  const op = (colon < 0 ? raw : raw.slice(0, colon)) as FilterOp;
  if (!OPS_BY_TYPE[field.type].includes(op)) return null;
  if (op === 'empty' || op === 'notEmpty') return { key: field.key, op };
  // A value op needs "<op>:"; the value itself may still be empty (a filter waiting for its value).
  if (colon < 0) return null;
  const rest = raw.slice(colon + 1);
  if (op !== 'in') return { key: field.key, op, value: rest };
  // Options in their own order, Empty last; anything else is dropped.
  const picked = new Set(rest.split('|'));
  const values = (field.options ?? []).map((o) => o.v).filter((v) => picked.has(v));
  if (picked.has(EMPTY_TOKEN)) values.push('');
  return values.length ? { key: field.key, op, values } : null;
}

function parseSystem(raw: string | undefined): SystemFilter[] {
  const tokens = (raw ?? '').split(',');
  let touch: SystemFilter | null = null;
  for (const t of tokens) if (t === 'touched' || t === 'untouched') touch = t;
  const dated = (['created7', 'modified7'] as const).filter((t) => tokens.includes(t));
  return touch ? [touch, ...dated] : [...dated];
}

function parseSort(raw: string | undefined, module: ModuleKey): ListSort {
  if (!raw) return { ...DEFAULT_SORT };
  const dir = raw.startsWith('-') ? 'desc' : 'asc';
  const key = dir === 'desc' ? raw.slice(1) : raw;
  return columnKeys(module).includes(key) ? { key, dir } : { ...DEFAULT_SORT };
}

function parsePage(raw: string | undefined): number {
  const n = Math.floor(Number(raw));
  return Number.isSafeInteger(n) && n >= 1 ? n : 1;
}

function parseTab(raw: string | undefined, module: ModuleKey): string | null {
  return raw !== undefined && !!boardField(module)?.options?.some((o) => o.v === raw) ? raw : null;
}

export function parseListState(params: SearchParams, module: ModuleKey, defaultSize = DEFAULT_SIZE): ListState {
  const get = (key: string) => one(params[key]);
  const filters: ListFilter[] = [];
  for (const field of filterableFields(module)) {
    const raw = get(`f.${field.key}`);
    const filter = raw === undefined ? null : parseFilter(field, raw);
    if (filter) filters.push(filter);
  }
  const size = Number(get('size'));
  return {
    q: (get('q') ?? '').trim(),
    filters,
    system: parseSystem(get('sys')),
    sort: parseSort(get('sort'), module),
    page: parsePage(get('page')),
    size: PAGE_SIZES.includes(size) ? size : defaultSize,
    tab: parseTab(get('v'), module),
    view: get('view') === 'kanban' && MODULES[module].kanban ? 'board' : 'table',
  };
}

function filterParam(f: ListFilter): string | null {
  if (f.op === 'empty' || f.op === 'notEmpty') return f.op;
  if (f.op === 'in') return f.values?.length ? `in:${f.values.map((v) => (v === '' ? EMPTY_TOKEN : v)).join('|')}` : null;
  return `${f.op}:${f.value ?? ''}`;
}

/** The URL query for a state, defaults left out. */
export function listStateToParams(state: ListState, defaultSize = DEFAULT_SIZE): URLSearchParams {
  const params = new URLSearchParams();
  const q = state.q.trim();
  if (q) params.set('q', q);
  for (const f of state.filters) {
    const value = filterParam(f);
    if (value !== null) params.set(`f.${f.key}`, value);
  }
  if (state.system.length) params.set('sys', state.system.join(','));
  if (state.sort.key !== DEFAULT_SORT.key || state.sort.dir !== DEFAULT_SORT.dir)
    params.set('sort', `${state.sort.dir === 'desc' ? '-' : ''}${state.sort.key}`);
  if (state.page > 1) params.set('page', String(state.page));
  if (state.size !== defaultSize) params.set('size', String(state.size));
  if (state.tab !== null) params.set('v', state.tab);
  if (state.view === 'board') params.set('view', 'kanban');
  return params;
}

/** Changing any of these starts the list again at page 1. */
const RESETS_PAGE = ['q', 'filters', 'system', 'size', 'tab'] as const;

/** The state after a change: page 1 when what is listed changed, filters in field order (so the URL is too). */
export function patchListState(module: ModuleKey, state: ListState, patch: Partial<ListState>): ListState {
  const next: ListState = { ...state, ...patch };
  if (patch.filters) {
    const order = filterableFields(module).map((f) => f.key);
    next.filters = [...patch.filters].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }
  const changed = RESETS_PAGE.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(state[k]));
  if (changed && patch.page === undefined) next.page = 1;
  return next;
}
