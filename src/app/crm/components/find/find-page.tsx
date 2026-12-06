// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, LoaderCircle, MapPin, Plus } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Search } from '@/lib/intel/types';
import { errorList, jsonFetch } from '@/app/crm/lib/api';
import { prunePicks, visibleRows, workerDown } from '@/app/crm/lib/find';
import type { InCrm } from '@/app/crm/lib/find';
import { createLatest } from '@/app/crm/lib/latest';
import { BulkPill } from '@/app/crm/components/list/bulk-pill';
import { EmptyState } from '@/app/crm/components/common/empty-state';
import { notify } from '@/app/crm/components/common/notify';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { ResultsTable } from './results-table';
import type { FindMode } from './results-table';
import { SearchForm } from './search-form';
import { SearchList } from './search-list';

// Find businesses (checklist D8): a Maps search for a niche in a place, then the businesses found, from which the
// owner adds leads to the CRM. Searches run in the browser worker; here they are queued and polled.

export type Queue = { queued: number; running: number; workerSeen: number | null };
export type FoundSearch = Search & { inCrm: Record<number, InCrm> };
export type FindData = { searches: FoundSearch[]; queue: Queue };

const POLL = 4000;
const NO_PICKS = new Set<number>();
const DOWN = "The browser worker isn't responding. The search runs as soon as it is back.";

function Banner({ children }: { children: string }) {
  return (
    <Alert variant="destructive" appearance="light" size="sm">
      <AlertIcon>
        <CircleAlert />
      </AlertIcon>
      <AlertTitle className="[overflow-wrap:anywhere]">{children}</AlertTitle>
    </Alert>
  );
}

/** What stands where results will be: queued, being read, or failed. */
function Pane({ search, down }: { search: FoundSearch; down: boolean }) {
  if (search.status === 'error') {
    return (
      <Card>
        <CardContent className="space-y-3 py-6">
          <div className="text-sm font-medium text-mono">Search failed</div>
          <Banner>{search.error || 'The search failed'}</Banner>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-6">
        <LoaderCircle className="size-5 shrink-0 animate-spin text-muted-foreground" />
        <div className="min-w-0 text-sm">
          <div className="font-medium text-mono">{search.status === 'running' ? 'Reading Google Maps' : 'Queued'}</div>
          {down ? <div className="mt-1 text-secondary-foreground">{DOWN}</div> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function FindPage({ initial, now: serverNow }: { initial: FindData; now: number }) {
  const router = useRouter();
  const zone = useTimeZone();
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [selected, setSelected] = useState<string | null>(initial.searches[0]?.key ?? null);
  const [mode, setMode] = useState<FindMode>('mid');
  const [rawPicks, setRawPicks] = useState<Set<number>>(NO_PICKS);
  const [limit, setLimit] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(createLatest());

  // One counter for every GET (polls, after a search, after an import): a late reply never overwrites a newer one.
  const refresh = useCallback(async () => {
    const n = latest.current.next();
    const res = await jsonFetch<FindData>('/api/intel/search');
    if (!latest.current.isLatest(n) || !res.ok || !res.data) return;
    setNow(Date.now());
    setData(res.data);
  }, []);

  const polling = data.searches.some((s) => s.status === 'queued' || s.status === 'running');
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => void refresh(), POLL);
    return () => clearInterval(timer);
  }, [polling, refresh]);

  const search = data.searches.find((s) => s.key === selected) ?? null;
  const rows = useMemo(() => (search ? visibleRows(search, mode, search.inCrm) : []), [search, mode]);
  // Only visible rows that are not in the CRM stay picked, whatever changed (mode, search, a poll, an import).
  const picks = useMemo(() => prunePicks(rawPicks, rows), [rawPicks, rows]);
  const counts = useMemo(
    () => ({ mid: search ? visibleRows(search, 'mid', search.inCrm).length : 0, all: search?.places.length ?? 0 }),
    [search],
  );

  function select(key: string) {
    setSelected(key);
    setRawPicks(NO_PICKS);
    setError(null);
  }

  function changeMode(next: FindMode) {
    if (!search) return;
    setMode(next);
    setRawPicks(prunePicks(rawPicks, visibleRows(search, next, search.inCrm)));
  }

  /** Queues a search (force: search again). Resolves to the error to show, or null. */
  async function start(query: string, location: string, force: boolean): Promise<string | null> {
    setBusy(true);
    const res = await jsonFetch<{ search: FoundSearch | null }>('/api/intel/search', {
      method: 'POST',
      json: { query, location, limit, force },
    });
    if (!res.ok) {
      setBusy(false);
      return errorList(res.errors) || "Couldn't start the search";
    }
    if (res.data?.search) select(res.data.search.key);
    await refresh();
    setBusy(false);
    return null;
  }

  async function again() {
    if (!search || busy) return;
    setError(null);
    const message = await start(search.query, search.location, true);
    if (message) setError(message);
  }

  async function add() {
    if (!search || busy || !picks.size) return;
    setBusy(true);
    setError(null);
    const res = await jsonFetch<{ ids: number[] }>('/api/intel/search/import', {
      method: 'POST',
      json: { key: search.key, indexes: [...picks], niche: search.query },
    });
    if (!res.ok || !res.data) {
      setBusy(false);
      setError(errorList(res.errors) || "Couldn't add to the CRM");
      return;
    }
    const n = res.data.ids.length;
    notify.success(n === 1 ? '1 lead added' : `${n} leads added`);
    setRawPicks(NO_PICKS);
    await refresh();
    router.refresh();
    setBusy(false);
  }

  const showsResults = search && (search.status === 'done' || search.status === 'cached');

  return (
    <>
      <PageHeader icon={MapPin} title="Find businesses" />
      <div className="container-fluid space-y-5 py-5">
        <SearchForm limit={limit} onLimit={setLimit} busy={busy} onSearch={(q, l) => start(q, l, false)} />
        {data.searches.length ? (
          <div className="grid items-start gap-5 md:grid-cols-[17rem_minmax(0,1fr)]">
            <SearchList searches={data.searches} selected={selected} now={now} zone={zone} onSelect={select} />
            <div className="min-w-0 space-y-4">
              {error ? <Banner>{error}</Banner> : null}
              {search && showsResults ? (
                <ResultsTable
                  search={search}
                  rows={rows}
                  counts={counts}
                  mode={mode}
                  onMode={changeMode}
                  picks={picks}
                  onPicks={setRawPicks}
                  busy={busy}
                  onAgain={() => void again()}
                  now={now}
                  zone={zone}
                />
              ) : search ? (
                <Pane search={search} down={workerDown(data.queue, now)} />
              ) : null}
            </div>
          </div>
        ) : (
          <EmptyState title="No searches yet" text="Search for a business type in a city to list the businesses on Google Maps." />
        )}
      </div>
      {picks.size ? (
        <BulkPill count={picks.size} onClear={() => setRawPicks(NO_PICKS)}>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void add()}>
            <Plus />
            Add {picks.size} to CRM
          </Button>
        </BulkPill>
      ) : null}
    </>
  );
}
