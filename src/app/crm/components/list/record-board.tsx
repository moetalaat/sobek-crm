// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { fmtDate, fmtMoney, subtitle } from '@/lib/crmTypes';
import type { CrmRecord, Labels, ModuleKey } from '@/lib/crmTypes';
import { jsonFetch, errorText } from '@/app/crm/lib/api';
import { boardColumns } from '@/app/crm/lib/board';
import type { BoardColumn } from '@/app/crm/lib/board';
import { boardField } from '@/app/crm/lib/list-state';
import { BoardView } from '@/app/crm/components/common/board-view';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { ZoneDay } from '@/app/crm/components/common/time-zone';

// A module's board (checklist B6): every record the search and filters leave, in a column per option of the board
// field. A card is C app/todo/all-tasks/task-card.tsx as a link to the record; a drop saves the new value.

const amount = (r: CrmRecord | undefined) => Number(r?.data.amount) || 0;

// Enter follows the link; Space (from the handle around it) picks the card up.
const enterOpens = (e: KeyboardEvent) => {
  if (e.key === 'Enter') e.stopPropagation();
};

function ColumnHead({ column, sum }: { column: BoardColumn; sum: number | null }) {
  return (
    <div className="flex items-center justify-between gap-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <OptionDot color={column.color} />
          <span className="truncate font-semibold text-sm">{column.label}</span>
        </span>
        <Badge variant="secondary" className="text-xs">
          {column.ids.length}
        </Badge>
      </div>
      {sum !== null ? <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">{fmtMoney(sum)}</span> : null}
    </div>
  );
}

function RecordCard({ module, record, labels }: { module: ModuleKey; record: CrmRecord; labels: Labels }) {
  const d = record.data;
  const sub = subtitle(record, labels);
  const due = d.due || d.closingDate;
  return (
    // A finger resting on the card picks it up, so a phone mustn't take that hold to select text or preview the link.
    <Link
      href={`/crm/${module}/${record.id}`}
      onKeyDown={enterOpens}
      className="block select-none [-webkit-touch-callout:none] rounded-md border bg-card p-3 shadow-xs outline-hidden focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="line-clamp-1 font-medium text-sm">{record.name || '—'}</span>
        </div>
        {sub ? <p className="text-muted-foreground text-xs line-clamp-2">{sub}</p> : null}
        <div className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
          <div className="flex min-w-0 items-center gap-2">
            {module === 'deals' && fmtMoney(d.amount) ? <span className="font-medium text-foreground">{fmtMoney(d.amount)}</span> : null}
            {due ? (
              <div className="flex items-center gap-1 text-[10px] tabular-nums whitespace-nowrap">
                <CalendarDays className="size-3" />
                <time suppressHydrationWarning>{fmtDate(due)}</time>
              </div>
            ) : null}
            {module === 'leads' && d.source ? <span className="truncate">{String(d.source)}</span> : null}
          </div>
          <time className="text-[10px] tabular-nums whitespace-nowrap" title="Created">
            <ZoneDay ts={record.createdAt} />
          </time>
        </div>
      </div>
    </Link>
  );
}

export function RecordBoard({ module, rows, labels }: { module: ModuleKey; rows: CrmRecord[]; labels: Labels }) {
  const router = useRouter();
  const columns = useMemo(() => boardColumns(module, rows), [module, rows]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const key = boardField(module)?.key;
  if (!key) return null;

  const move = async (id: number, to: string | null) => {
    const res = await jsonFetch(`/api/crm/records/${id}`, { method: 'PATCH', json: { data: { [key]: to } } });
    if (!res.ok) return errorText(res.errors, "Couldn't move it");
    router.refresh();
    return null;
  };

  return (
    <BoardView
      columns={columns}
      head={(column) => (
        <ColumnHead column={column} sum={module === 'deals' ? column.ids.reduce((s, id) => s + amount(byId.get(id)), 0) : null} />
      )}
      card={(id) => {
        const record = byId.get(id);
        return record ? <RecordCard module={module} record={record} labels={labels} /> : null;
      }}
      onMove={move}
    />
  );
}
