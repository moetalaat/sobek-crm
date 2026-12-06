// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
export type ApiResult<T> = { ok: boolean; status: number; data: T | null; errors: string[] };

/** fetch + JSON that never throws: a network failure is status 0. */
export async function jsonFetch<T>(
  url: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<ApiResult<T>> {
  const { json, headers, ...rest } = init;
  const h = new Headers(headers);
  if (json !== undefined) {
    h.set('content-type', 'application/json');
    rest.body = JSON.stringify(json);
  }
  try {
    const res = await fetch(url, { ...rest, headers: h });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const obj = body && typeof body === 'object' ? (body as { errors?: unknown }) : null;
    const errors = Array.isArray(obj?.errors) ? obj.errors.filter((e): e is string => typeof e === 'string') : [];
    return { ok: res.ok, status: res.status, data: res.ok ? (body as T) : null, errors };
  } catch {
    return { ok: false, status: 0, data: null, errors: [] };
  }
}

const PREFIX = /^[\w.]+: /;

function items(errors: unknown): string[] {
  return Array.isArray(errors) ? errors.filter((e): e is string => typeof e === 'string') : [];
}

/** The first error without its "key: " prefix, else the fallback. */
export function errorText(errors: unknown, fallback: string): string {
  const first = items(errors)[0];
  return first ? first.replace(PREFIX, '') || fallback : fallback;
}

/** Every error without its prefix, joined with ". ". */
export function errorList(errors: unknown): string {
  return items(errors)
    .map((e) => e.replace(PREFIX, ''))
    .join('. ');
}

/** key -> message, for "key: message" items only. */
export function fieldErrors(errors: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of items(errors)) {
    const m = /^([\w.]+): (.*)$/.exec(e);
    if (m && !(m[1] in out)) out[m[1]] = m[2];
  }
  return out;
}
