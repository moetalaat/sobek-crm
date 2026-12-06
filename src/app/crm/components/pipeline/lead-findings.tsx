// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { RecordDetail } from '@/lib/crmTypes';
import { sourceLabel, webSource } from '@/app/crm/lib/related';

// The lead sheet's Findings tab (checklist D4): the research notes, newest first, read-only.

export function LeadFindings({ detail }: { detail: RecordDetail }) {
  const findings = detail.notes.filter((n) => n.kind === 'finding');
  if (!findings.length) return <p className="py-6 text-center text-sm text-muted-foreground">No findings yet</p>;
  return (
    <ul className="divide-y divide-border">
      {findings.map((n) => (
        <li key={n.id} className="flex flex-col gap-1 py-3 text-sm">
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{n.body}</p>
          {webSource(n.source) ? (
            <a
              href={n.source}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-xs text-muted-foreground underline hover:text-primary"
            >
              Source
            </a>
          ) : n.source ? (
            <span title={n.source} className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
              Source: {sourceLabel(n.source)}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
