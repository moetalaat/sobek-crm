// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Card } from '@/components/ui/card';
import { ACTIVITY_MODULES } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { identityName } from '@/app/crm/lib/record';
import { splitOpenClosed } from '@/app/crm/lib/related';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { AddActivityMenu, aboutLabels } from './add-activity-menu';
import { RelatedRow } from './related-row';

// C app/crm/company/company-records-tasks.tsx: the tasks, meetings and calls about this record, open first, then the
// closed ones, dimmed (checklist C12).

export function TabActivities({ detail, now }: { detail: RecordDetail; now: number }) {
  const zone = useTimeZone();
  const sheet = useRecordSheet();
  const { record, labels } = detail;
  const { open, closed } = splitOpenClosed(
    detail.related.filter((r) => ACTIVITY_MODULES.includes(r.module)),
    now,
    zone,
  );
  const rows = [...open, ...closed];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-sm font-semibold">Activities</h2>
        <AddActivityMenu
          onAdd={(m) => sheet.openNew(m, { related: record.id }, aboutLabels(labels, record.id, identityName(record), record.module))}
        />
      </div>
      {rows.length ? (
        <Card className="shadow-none divide-y divide-border">
          {rows.map((r) => (
            <RelatedRow key={r.id} record={r} labels={labels} now={now} />
          ))}
        </Card>
      ) : (
        <div className="py-6 text-center text-sm text-muted-foreground">No activities</div>
      )}
    </div>
  );
}
