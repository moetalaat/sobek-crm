// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { MODULES, fieldsOf } from '@/lib/crmTypes';
import type { Field, ModuleKey } from '@/lib/crmTypes';

// Bulk actions on a list's ticked rows (checklist B4).

/** The fields a mass update can set: neither required nor textareas. A tags value replaces the tags. */
export const massFields = (module: ModuleKey): Field[] =>
  fieldsOf(module).filter((f) => !f.required && f.type !== 'textarea');

/** The field a mass update starts on: the first select, else the first field. */
export function defaultMassField(module: ModuleKey): Field {
  const fields = massFields(module);
  return fields.find((f) => f.type === 'select') ?? fields[0];
}

/** "1 lead", "12 leads". */
export function countLabel(module: ModuleKey, n: number): string {
  const def = MODULES[module];
  return `${n} ${(n === 1 ? def.single : def.name).toLowerCase()}`;
}
