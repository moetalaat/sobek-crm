// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { title } from '@/brand';
import { inCrm, listSearches } from '@/lib/intel/searches';
import { queueSize } from '@/lib/intel/store';
import { FindPage } from '@/app/crm/components/find/find-page';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Find businesses') };

/** Find businesses (checklist D8). The first render has the same shape as GET /api/intel/search. */
export default async function Page() {
  // The clock is read here; the client takes its own only inside handlers (the zone comes from the time-zone provider).
  const now = Date.now();
  const initial = { searches: listSearches().map((s) => ({ ...s, inCrm: inCrm(s) })), queue: queueSize() };
  // A keyed Fragment (the hydration rule).
  return (
    <Fragment key="find">
      <FindPage initial={initial} now={now} />
    </Fragment>
  );
}
