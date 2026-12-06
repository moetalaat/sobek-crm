// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { LoaderCircle } from 'lucide-react';
import { Card, CardHeader, CardHeading, CardTitle } from '@/components/ui/card';
import type { Search } from '@/lib/intel/types';
import { listStatus, searchTitle } from '@/app/crm/lib/find';

// D8: the recent searches (newest 40). A click selects one; queued and running ones show a spinner.

export function SearchList({
  searches,
  selected,
  now,
  zone,
  onSelect,
}: {
  searches: Search[];
  selected: string | null;
  now: number;
  zone: string;
  onSelect(key: string): void;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardHeading>
          <CardTitle>Searches</CardTitle>
        </CardHeading>
      </CardHeader>
      <div id="find-list" className="flex max-h-80 flex-col overflow-y-auto border-t border-border md:max-h-none">
        {searches.map((s) => {
          const open = s.status === 'queued' || s.status === 'running';
          return (
            <button
              key={s.key}
              type="button"
              aria-current={s.key === selected ? 'true' : undefined}
              onClick={() => onSelect(s.key)}
              className="flex items-center gap-3 border-b border-border px-5 py-3 text-start last:border-b-0 hover:bg-muted/50 aria-[current=true]:bg-muted"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-mono">{searchTitle(s)}</span>
                <span className="block text-xs text-muted-foreground">{listStatus(s, now, zone)}</span>
              </span>
              {open ? <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" /> : null}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
