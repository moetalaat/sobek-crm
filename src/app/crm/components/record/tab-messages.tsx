// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { RecordDetail } from '@/lib/crmTypes';
import { composePrefill } from '@/app/crm/lib/compose';
import { identityName } from '@/app/crm/lib/record';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { aboutLabels } from './add-activity-menu';
import { RelatedRow } from './related-row';

// The messages about this record, newest first (checklist C12); "New" opens Compose about it (C14).

export function TabMessages({ detail, now }: { detail: RecordDetail; now: number }) {
  const sheet = useRecordSheet();
  const { record, labels } = detail;
  const rows = detail.related.filter((r) => r.module === 'messages');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-sm font-semibold">Messages</h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => sheet.openCompose(composePrefill(record), aboutLabels(labels, record.id, identityName(record), record.module))}
        >
          <Plus />
          New
        </Button>
      </div>
      {rows.length ? (
        <Card className="shadow-none divide-y divide-border">
          {rows.map((r) => (
            <RelatedRow key={r.id} record={r} labels={labels} now={now} />
          ))}
        </Card>
      ) : (
        <div className="py-6 text-center text-sm text-muted-foreground">No messages</div>
      )}
    </div>
  );
}
