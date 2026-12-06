// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { BRAND } from '@/brand';
import type { RecordDetail } from '@/lib/crmTypes';
import { groupByDay } from '@/app/crm/lib/activity';
import { timelineEntries } from '@/app/crm/lib/record';
import { ActivityFeed } from '@/app/crm/components/activity/activity-feed';
import { useTimeZone } from '@/app/crm/components/common/time-zone';

// The record's history and its related records' arrivals, by day, newest first (checklist C18).

export function TabTimeline({ detail, now }: { detail: RecordDetail; now: number }) {
  const zone = useTimeZone();
  const groups = groupByDay(timelineEntries(detail), (e) => e.at, now, zone);
  if (!groups.length) return <div className="py-6 text-center text-sm text-muted-foreground">Nothing has happened yet</div>;
  return <ActivityFeed groups={groups} owner={BRAND.owner} agent={BRAND.agent} />;
}
