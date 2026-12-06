// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment, cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { title } from '@/brand';
import { detail } from '@/lib/crm';
import { isModule } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { waConfigured } from '@/lib/whatsapp/client';
import type { SearchParams } from '@/app/crm/lib/list-state';
import { identityName, recordTabs, type TabKey } from '@/app/crm/lib/record';
import { RecordView } from '@/app/crm/components/record/record-view';

type Props = { params: Promise<{ module: string; id: string }>; searchParams: Promise<SearchParams> };

/** The record at `/crm/<module>/<id>`; null for an unknown module, an id that isn't a number, a missing record or
 *  one of another module. Cached for the request, so the title and the page read it once. */
const load = cache((module: string, id: string): RecordDetail | null => {
  if (!isModule(module) || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return null;
  const d = detail(Number(id));
  return d && d.record.module === module ? d : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module, id } = await params;
  const d = load(module, id);
  return d ? { title: title(identityName(d.record)) } : {};
}

/** A record's page (checklist C1): `/crm/leads/12`, `/crm/deals/4?tab=notes`. */
export default async function RecordPage({ params, searchParams }: Props) {
  const { module, id } = await params;
  const d = load(module, id);
  if (!d) notFound();
  const query = await searchParams;
  const tab: TabKey = recordTabs(d.record.module, d).find((t) => t.key === query.tab)?.key ?? 'overview';
  const waReady = d.record.module === 'messages' && waConfigured();
  // A keyed Fragment, as in the CRM layout: in a production build the page's output sits in Next's list of children,
  // and React 19.2 forgets that slot if RecordView's code is still loading when hydration reaches it.
  // The view's own key is the record's id: stepping to another record (j, k) starts it afresh.
  return (
    <Fragment key="record">
      <RecordView key={d.record.id} detail={d} waReady={waReady} tab={tab} now={Date.now()} />
    </Fragment>
  );
}
