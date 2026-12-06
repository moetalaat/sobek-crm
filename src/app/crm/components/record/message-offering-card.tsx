// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Card, CardContent, CardHeader, CardHeading, CardTitle } from '@/components/ui/card';
import type { RecordDetail } from '@/lib/crmTypes';
import { FileRow } from './offering-card';

// The offering of the record a message is about, read-only (checklist C13): what to pitch, its details and the files
// that go with it, without remove buttons. It is edited on the record itself.

export function MessageOfferingCard({ detail }: { detail: RecordDetail }) {
  const { offering } = detail;
  if (!offering) return null;
  const empty = !offering.offer && !offering.details && !offering.files.length;
  return (
    <Card className="shadow-none">
      <CardHeader className="min-h-12">
        <CardHeading>
          <CardTitle className="[overflow-wrap:anywhere]">Offering for {offering.name}</CardTitle>
        </CardHeading>
      </CardHeader>
      <CardContent className="p-0">
        {empty ? (
          <div className="px-3.5 py-6 text-center text-sm text-muted-foreground">Nothing on the offering yet</div>
        ) : (
          <>
            {offering.offer || offering.details ? (
              <div className="space-y-1.5 px-3.5 py-3">
                {offering.offer ? <div className="text-sm font-medium text-mono [overflow-wrap:anywhere]">{offering.offer}</div> : null}
                {offering.details ? (
                  <div className="whitespace-pre-wrap text-sm text-secondary-foreground [overflow-wrap:anywhere]">{offering.details}</div>
                ) : null}
              </div>
            ) : null}
            {offering.files.length ? (
              <div className="divide-y divide-border border-t border-border first:border-t-0">
                {offering.files.map((f) => (
                  <FileRow key={f.id} file={f} />
                ))}
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
