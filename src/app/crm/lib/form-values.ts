// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { z } from 'zod';
import { fieldsOf, joinTags, splitTags } from '@/lib/crmTypes';
import type { Field, ModuleKey, Values } from '@/lib/crmTypes';

// A record as the record sheet's form holds it, and back. In the form tags are a list, a lookup is an id or null,
// and everything else is text ('' for empty), as the inputs give it. The server checks and normalises the rest.

export type FormValue = string | string[] | number | null;
export type FormValues = Record<string, FormValue>;

const lookupId = (v: unknown): number | null => {
  const id = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** Every field of the module, from a record's values (or none). */
export function formDefaults(module: ModuleKey, data: Values = {}): FormValues {
  const out: FormValues = {};
  for (const f of fieldsOf(module)) {
    const v = data[f.key];
    if (f.type === 'tags') out[f.key] = splitTags(v);
    else if (f.type === 'lookup') out[f.key] = lookupId(v);
    else out[f.key] = v === null || v === undefined ? '' : String(v);
  }
  return out;
}

/** What POST and PATCH send: every field key, null for an empty one. */
export function toPayload(module: ModuleKey, v: FormValues): Values {
  const out: Values = {};
  for (const f of fieldsOf(module)) {
    const x = v[f.key];
    if (f.type === 'tags') {
      const tags = Array.isArray(x) ? x : splitTags(x);
      out[f.key] = tags.length ? joinTags(tags) : null;
    } else if (x === null || x === undefined || x === '' || Array.isArray(x)) out[f.key] = null;
    else if (f.type === 'number' || f.type === 'currency') {
      const n = Number(x);
      out[f.key] = Number.isFinite(n) ? n : null;
    } else if (f.type === 'lookup') out[f.key] = lookupId(x);
    else out[f.key] = typeof x === 'number' ? x : String(x);
  }
  return out;
}

/** "Add a subject", "Add an account name". */
export function requiredMessage(f: Pick<Field, 'label'>): string {
  const label = f.label.toLowerCase();
  return `Add ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}`;
}

const filled = (v: unknown) => (typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined);

/** The form's check before it saves: each required field has a value. Everything else is the server's to judge. */
export function formSchema(module: ModuleKey) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of fieldsOf(module)) shape[f.key] = f.required ? z.any().refine(filled, requiredMessage(f)) : z.any();
  return z.object(shape);
}
