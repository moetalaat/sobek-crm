// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { RecordDetail } from '@/lib/crmTypes';
import { OfferingCard } from './offering-card';
import { RelatedRow } from './related-row';

// The Offering tab (checklist C11): "Sites and reports", the offering records made for this one, over the offer text and its files.

export function TabOffering({ detail, now, onChange }: { detail: RecordDetail; now: number; onChange(d: RecordDetail): void }) {
  const { record, labels } = detail;
  const rows = detail.related.filter((r) => r.module === 'offerings');
  const industry = record.data.industry ? String(record.data.industry) : null;
  const newOffering = `/crm/offerings/new?${new URLSearchParams({ related: String(record.id), ...(industry ? { industry } : {}) })}`;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <h2 className="text-sm font-semibold">Sites and reports</h2>
          <Button size="sm" variant="outline" asChild>
            <Link href={newOffering}>
              <Plus />
              New
            </Link>
          </Button>
        </div>
        {rows.length ? (
          <Card className="shadow-none divide-y divide-border">
            {rows.map((r) => (
              <RelatedRow key={r.id} record={r} labels={labels} now={now} />
            ))}
          </Card>
        ) : (
          <div className="px-1.5 text-sm text-muted-foreground">Nothing made yet</div>
        )}
      </div>
      <OfferingCard detail={detail} title="Offering" editOffer onChange={onChange} />
    </div>
  );
}
