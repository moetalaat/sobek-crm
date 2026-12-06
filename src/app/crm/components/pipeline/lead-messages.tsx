// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import Link from 'next/link';
import { fmtDate } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';

// The lead sheet's Messages tab (checklist D5): every message about the lead, oldest first.

export function LeadMessages({ detail }: { detail: RecordDetail }) {
  const rows = detail.related.filter((r) => r.module === 'messages').sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">No messages yet</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((m) => (
        <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <Link href={`/crm/messages/${m.id}`} className="min-w-0 truncate font-medium hover:text-primary">
            {m.name || '—'}
          </Link>
          {/* "Sent On" is a day on the wall clock, not a moment, so no zone is involved. */}
          <span className="shrink-0 text-xs text-muted-foreground">
            {[m.data.status, m.data.sentOn ? fmtDate(m.data.sentOn) : null].filter(Boolean).join(', ')}
          </span>
        </li>
      ))}
    </ul>
  );
}
