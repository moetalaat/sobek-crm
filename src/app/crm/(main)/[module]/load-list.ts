// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import 'server-only';
import { cookies } from 'next/headers';
import { labelsFor, listRecords, nicheIds, touchedIds } from '@/lib/crm';
import { currentNiche } from '@/lib/crmScope';
import type { CrmRecord, Labels, ModuleKey } from '@/lib/crmTypes';
import { DEFAULT_SIZE, PAGE_SIZES, parseListState } from '@/app/crm/lib/list-state';
import type { ListState, SearchParams } from '@/app/crm/lib/list-state';
import { queryRecords } from '@/app/crm/lib/list-query';
import type { ListResult } from '@/app/crm/lib/list-query';

export type ListData = {
  state: ListState;
  result: ListResult;
  /** Names for the lookups in the rows shown. */
  labels: Labels;
  /** Records in the niche scope, before search and filters. */
  inScope: number;
  /** The page size the URL leaves out: the cookie `crm_per`, else 50. */
  defaultSize: number;
};

/** Every record of a module in the niche scope, before search and filters. */
export async function scopedRecords(module: ModuleKey): Promise<CrmRecord[]> {
  const niche = await currentNiche();
  const all = listRecords(module);
  const scope = niche ? nicheIds(niche) : null;
  return scope ? all.filter((r) => scope.has(r.id)) : all;
}

/** Every record of every module in the niche scope, in listRecords() order. */
export async function scopedAll(): Promise<CrmRecord[]> {
  const niche = await currentNiche();
  const all = listRecords();
  const scope = niche ? nicheIds(niche) : null;
  return scope ? all.filter((r) => scope.has(r.id)) : all;
}

/** A module's list as its URL asks for it, in the niche scope. Shared by the list page and `/new`. */
export async function loadList(
  module: ModuleKey,
  searchParams: SearchParams | Promise<SearchParams>,
): Promise<ListData> {
  const records = await scopedRecords(module);

  const per = Number((await cookies()).get('crm_per')?.value);
  const defaultSize = PAGE_SIZES.includes(per) ? per : DEFAULT_SIZE;
  const state = parseListState(await searchParams, module, defaultSize);

  // Finding what has been worked on reads every record, so only a filter that asks for it pays for it.
  const touched = state.system.some((s) => s === 'touched' || s === 'untouched') ? touchedIds() : new Set<number>();
  const result = queryRecords(records, state, { module, labels: labelsFor(records), touched, now: Date.now() });
  return { state, result, labels: labelsFor(result.rows), inScope: records.length, defaultSize };
}
