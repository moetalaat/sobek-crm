// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { identityName } from '@/app/crm/lib/record';
import { closedAt, relatedValues } from '@/app/crm/lib/related';
import { fmtDay } from '@/app/crm/lib/time';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import type { CrmRecord, Labels } from '@/lib/crmTypes';

// C app/crm/company/company-records-tasks.tsx: a related record as a row (checklist C12): its module's icon, its name
// (a link to its page), the values per module and the day it was made. A closed one is dimmed.

export function RelatedRow({ record, labels, now }: { record: CrmRecord; labels: Labels; now: number }) {
  const zone = useTimeZone();
  const Icon = MODULE_ICONS[record.module];
  const values = relatedValues(record, labels);
  return (
    <div
      data-related-row
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-sm', closedAt(record, now, zone) && 'opacity-60')}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <Link
        href={`/crm/${record.module}/${record.id}`}
        className="min-w-0 max-w-full font-medium text-mono hover:text-primary [overflow-wrap:anywhere]"
      >
        {identityName(record)}
      </Link>
      {values.length ? <span suppressHydrationWarning className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">{values.join(' · ')}</span> : null}
      <span className="ms-auto shrink-0 text-xs text-muted-foreground">{fmtDay(record.createdAt, zone, now)}</span>
    </div>
  );
}
