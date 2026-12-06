// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { History } from 'lucide-react';
import { BRAND } from '@/brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MODULE_KEYS, MODULES } from '@/lib/crmTypes';
import type { ActivityItem } from '@/lib/crmTypes';
import { actorOptions, activityUrl, groupByDay, toFeedEntry } from '@/app/crm/lib/activity';
import type { ActivityFilters } from '@/app/crm/lib/activity';
import { jsonFetch } from '@/app/crm/lib/api';
import { createLatest } from '@/app/crm/lib/latest';
import { ActivityFeed } from '@/app/crm/components/activity/activity-feed';
import { LeftOffCard } from '@/app/crm/components/activity/left-off-card';
import type { LeftOff } from '@/app/crm/components/activity/left-off-card';
import { EmptyState } from '@/app/crm/components/common/empty-state';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { useShortcut } from '@/app/crm/components/shell/use-shortcut';

const PAGE = 100;
const ANY = '__any__';
const NONE: ActivityFilters = { actor: '', module: '', q: '' };

export function ActivityPage({ items, actors, left, now: serverNow }: { items: ActivityItem[]; actors: string[]; left: LeftOff | null; now: number }) {
  const zone = useTimeZone();
  const [list, setList] = useState(items);
  const [more, setMore] = useState(items.length === PAGE);
  const [filters, setFilters] = useState<ActivityFilters>(NONE);
  const [now, setNow] = useState(serverNow);
  const [busy, setBusy] = useState(false);
  const latest = useRef(createLatest());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);
  useShortcut('/', () => search.current?.focus());

  const options = useMemo(() => actorOptions(actors, BRAND.owner), [actors]);
  const groups = useMemo(() => groupByDay(list.map(toFeedEntry), (e) => e.at, now, zone), [list, now, zone]);
  // The feed element is kept between keystrokes, so typing in the search doesn't re-render every row.
  const feed = useMemo(() => <ActivityFeed groups={groups} owner={BRAND.owner} agent={BRAND.agent} />, [groups]);
  const filtered = !!(filters.actor || filters.module || filters.q);

  // One counter for the filter GETs and "Show older": a filter change drops a pending older page.
  async function load(next: ActivityFilters, before?: number) {
    const n = latest.current.next();
    setBusy(true);
    const res = await jsonFetch<ActivityItem[]>(activityUrl(next, before));
    if (!latest.current.isLatest(n)) return;
    setBusy(false);
    if (!res.ok || !Array.isArray(res.data)) return;
    const rows = res.data;
    setNow(Date.now());
    setList((prev) => (before === undefined ? rows : [...prev, ...rows]));
    setMore(rows.length === PAGE);
  }

  function change(next: ActivityFilters) {
    setFilters(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(next), 200);
  }

  return (
    <>
      <PageHeader icon={History} title="Activity" />
      <div className="container-fluid py-5">
        {left ? <LeftOffCard left={left} /> : null}
        <div className="flex flex-wrap items-center gap-2.5 mb-6">
          <Select value={filters.actor || ANY} onValueChange={(v) => change({ ...filters, actor: v === ANY ? '' : v })}>
            <SelectTrigger size="sm" className="w-40" aria-label="Actor">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.label} value={o.value || ANY}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.module || ANY} onValueChange={(v) => change({ ...filters, module: v === ANY ? '' : v })}>
            <SelectTrigger size="sm" className="w-40" aria-label="Module">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>All modules</SelectItem>
              {MODULE_KEYS.map((m) => (
                <SelectItem key={m} value={m}>
                  {MODULES[m].name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            ref={search}
            className="w-full sm:w-64"
            placeholder="Search activity"
            aria-label="Search activity"
            value={filters.q}
            onChange={(e) => change({ ...filters, q: e.target.value })}
          />
        </div>
        {list.length ? (
          <div id="activity-feed">
            {feed}
            {more ? (
              <div className="flex justify-center pt-8">
                <Button variant="outline" disabled={busy} onClick={() => void load(filters, list[list.length - 1].id)}>
                  {busy ? 'Loading' : 'Show older'}
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState title={filtered ? 'No activity matches' : 'No activity yet'} />
        )}
      </div>
    </>
  );
}
