// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import 'server-only';
import { Fragment } from 'react';
import type { ReactNode } from 'react';
import type { ModuleKey } from '@/lib/crmTypes';
import { offeringStats } from '@/app/crm/lib/offering-stats';
import { OfferingStats } from '@/app/crm/components/list/offering-stats';
import { scopedRecords } from './load-list';

/** What a module's list shows under the page header (RecordList's `header`), on the list page and behind `/new`'s
 *  sheet alike: the offerings get their stats, over every offering in the niche scope, whatever the search, filters
 *  and tab. Other modules show nothing there. */
export async function listHeader(module: ModuleKey): Promise<ReactNode> {
  if (module !== 'offerings') return undefined;
  const stats = offeringStats(await scopedRecords(module));
  // A keyed Fragment, as around RecordList itself: RecordList lists the header beside the list, and React 19.2
  // forgets an unkeyed slot there if OfferingStats' code is still loading when hydration reaches it.
  return (
    <Fragment key="stats">
      <OfferingStats stats={stats} />
    </Fragment>
  );
}
