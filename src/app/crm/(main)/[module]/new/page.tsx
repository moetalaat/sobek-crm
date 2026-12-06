// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { title } from '@/brand';
import { clean, labelsFor } from '@/lib/crm';
import { MODULES, fieldsOf, isModule } from '@/lib/crmTypes';
import type { ModuleKey, Values } from '@/lib/crmTypes';
import type { SearchParams } from '@/app/crm/lib/list-state';
import { OpenNew } from '@/app/crm/components/list/open-new';
import { RecordList } from '@/app/crm/components/list/record-list';
import { listHeader } from '../list-header';
import { loadList } from '../load-list';

type Props = { params: Promise<{ module: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module } = await params;
  return isModule(module) ? { title: title(`New ${MODULES[module].single.toLowerCase()}`) } : {};
}

/** The values the URL gives the new record: each field it names, kept only when the server would take it as is. */
function prefill(module: ModuleKey, params: SearchParams): Values {
  const out: Values = {};
  for (const f of fieldsOf(module)) {
    const raw = params[f.key];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const { data, errors } = clean(module, { [f.key]: raw });
    if (!errors.length) out[f.key] = data[f.key];
  }
  return out;
}

/** `/crm/leads/new?industry=Dental`: the list with the new-record sheet open over it, prefilled from the URL. */
export default async function NewRecordPage({ params, searchParams }: Props) {
  const { module } = await params;
  if (!isModule(module)) notFound();
  const query = await searchParams;
  const list = await loadList(module, query);
  // The list behind the sheet is the list page's, offering stats included.
  const header = await listHeader(module);
  const values = prefill(module, query);
  // Names for the lookups the URL set (`?related=12`).
  const labels = labelsFor([{ id: 0, module, name: '', data: values, createdAt: 0, updatedAt: 0 }]);
  // RecordList in a keyed Fragment, as in the CRM layout and the list page; OpenNew renders nothing, so needs none.
  return (
    <>
      <Fragment key="list">
        <RecordList module={module} {...list} header={header} />
      </Fragment>
      <OpenNew module={module} values={values} labels={labels} />
    </>
  );
}
