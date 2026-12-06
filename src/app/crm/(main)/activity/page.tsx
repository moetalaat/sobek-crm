// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { cookies } from 'next/headers';
import { BRAND, title } from '@/brand';
import { nicheIds } from '@/lib/crm';
import { currentNiche } from '@/lib/crmScope';
import { activityActors, listActivity } from '@/lib/crmLog';
import { leftOff } from '@/app/crm/lib/activity';
import { TZ_COOKIE, safeZone } from '@/app/crm/lib/time';
import { ActivityPage } from '@/app/crm/components/activity/activity-page';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Activity') };

/** Activity (checklist D7): the feed of what the owner and the agent changed, niche-scoped, newest first. */
export default async function Page() {
  const niche = await currentNiche();
  const zone = safeZone((await cookies()).get(TZ_COOKIE)?.value);
  const items = listActivity({ limit: 100, ids: niche ? nicheIds(niche) : undefined });
  const actors = activityActors();
  const now = Date.now();
  const left = leftOff(items, BRAND.owner, now, zone);
  // A keyed Fragment (the hydration rule), keyed by the niche so a niche change remounts the page with its new first page.
  return (
    <Fragment key={`activity:${niche ?? ''}`}>
      <ActivityPage items={items} actors={actors} left={left} now={now} />
    </Fragment>
  );
}
