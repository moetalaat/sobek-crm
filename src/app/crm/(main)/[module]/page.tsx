// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { title } from '@/brand';
import { MODULES, isModule } from '@/lib/crmTypes';
import type { SearchParams } from '@/app/crm/lib/list-state';
import { RecordList } from '@/app/crm/components/list/record-list';
import { listHeader } from './list-header';
import { loadList } from './load-list';

type Props = { params: Promise<{ module: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module } = await params;
  return isModule(module) ? { title: title(MODULES[module].name) } : {};
}

/** A module's list: `/crm/leads`, `/crm/deals?v=Proposal+sent`… Offerings show their stats under the header. */
export default async function ModuleListPage({ params, searchParams }: Props) {
  const { module } = await params;
  if (!isModule(module)) notFound();
  const list = await loadList(module, searchParams);
  const header = await listHeader(module);
  // A keyed Fragment, as in the CRM layout: in a production build the page's output sits in Next's list of children,
  // and React 19.2 forgets that slot if RecordList's code is still loading when hydration reaches it.
  return (
    <Fragment key="list">
      <RecordList module={module} {...list} header={header} />
    </Fragment>
  );
}
