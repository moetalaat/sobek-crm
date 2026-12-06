// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { CrmRecord, ModuleKey } from '@/lib/crmTypes';
import { boardField } from '@/app/crm/lib/list-state';

// A module's board (checklist B6): one column per option of its board field (`MODULES[m].kanban`), in the field's
// order, then "None" for the records with no value (or a value no option has any more), only when there are some.

export type BoardColumn = {
  /** The option, or null for "None". */
  value: string | null;
  label: string;
  color: string | null;
  /** The records in the column, in the order given. */
  ids: number[];
  /** Deals: the sum of their amounts. Other modules: null. */
  sum: number | null;
};

const NONE_COLOR = 'var(--s8)';

export function boardColumns(module: ModuleKey, records: CrmRecord[]): BoardColumn[] {
  const field = boardField(module);
  if (!field) return [];
  const sum = module === 'deals' ? 0 : null;
  const columns: BoardColumn[] = (field.options ?? []).map((o) => ({ value: o.v, label: o.v, color: o.c, ids: [], sum }));
  const none: BoardColumn = { value: null, label: 'None', color: NONE_COLOR, ids: [], sum };
  const byValue = new Map(columns.map((c) => [c.value, c]));
  for (const r of records) {
    const column = byValue.get(String(r.data[field.key] ?? '')) ?? none;
    column.ids.push(r.id);
    if (column.sum !== null) column.sum += Number(r.data.amount) || 0;
  }
  return none.ids.length ? [...columns, none] : columns;
}
