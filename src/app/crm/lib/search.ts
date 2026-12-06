// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { MODULE_KEYS } from '@/lib/crmTypes';
import type { ModuleKey } from '@/lib/crmTypes';

export type Hit = { id: number; name: string; module: ModuleKey; sub: string };

/** Hits grouped by module, in MODULE_KEYS order; the order within a module is kept. */
export function groupHits(hits: Hit[]): { module: ModuleKey; hits: Hit[] }[] {
  return MODULE_KEYS.map((module) => ({ module, hits: hits.filter((h) => h.module === module) })).filter(
    (g) => g.hits.length > 0,
  );
}
