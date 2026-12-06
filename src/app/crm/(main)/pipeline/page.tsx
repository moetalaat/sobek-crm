// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { title } from '@/brand';
import { hasOffering, listRecords } from '@/lib/crm';
import { db } from '@/lib/db';
import { waConfigured } from '@/lib/whatsapp/client';
import type { PipeCard } from '@/app/crm/lib/pipeline';
import { PipelineView } from '@/app/crm/components/pipeline/pipeline-view';
import { scopedRecords } from '../[module]/load-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Pipeline') };

/** The pipeline (checklist D1): the leads in the niche scope as cards, with what their messages, offerings and
 *  findings say. A read of the same data as the old page. */
export default async function PipelinePage() {
  const leads = await scopedRecords('leads');
  // Only the leads are niche-scoped; their messages and offerings are matched through `related`, as before.
  const messages = listRecords('messages');
  const offerings = listRecords('offerings');
  const findings = new Map(
    (
      db().prepare("SELECT record_id AS id, COUNT(*) AS n FROM crm_notes WHERE kind = 'finding' GROUP BY record_id").all() as {
        id: number;
        n: number;
      }[]
    ).map((r) => [r.id, r.n]),
  );
  const cards: PipeCard[] = leads.map((l) => {
    const mine = messages.filter((m) => m.data.related === l.id);
    return {
      id: l.id,
      name: l.name,
      status: (l.data.status as string) ?? 'New',
      city: [l.data.city, l.data.country].filter(Boolean).join(', '),
      niche: (l.data.industry as string) ?? '',
      rating: (l.data.googleRating as number) ?? null,
      reviews: (l.data.googleReviews as number) ?? null,
      tags: (l.data.tags as string) ?? '',
      channels: l.data,
      offerings: [
        ...new Set(
          offerings.filter((o) => o.data.related === l.id && o.data.status !== 'Shelved').map((o) => String(o.data.type ?? 'Offering')),
        ),
      ],
      hasOffering: hasOffering(l.id),
      drafts: mine.filter((m) => m.data.status === 'Draft' || m.data.status === 'Ready').length,
      sent: mine.filter((m) => m.data.status === 'Sent' || m.data.status === 'No reply').length,
      replied: mine.some((m) => m.data.status === 'Replied'),
      findings: findings.get(l.id) ?? 0,
      updatedAt: l.updatedAt,
    };
  });
  // A keyed Fragment, as in the CRM layout: in a production build the page's output sits in Next's list of children,
  // and React 19.2 forgets that slot if PipelineView's code is still loading when hydration reaches it.
  return (
    <Fragment key="pipeline">
      <PipelineView cards={cards} waReady={waConfigured()} />
    </Fragment>
  );
}
