// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { BRAND } from '@/brand';
import { BrandCard } from '@/app/crm/components/settings/brand-card';

export const dynamic = 'force-dynamic';

/** The six values the brand comes from (checklist E9); an empty one reads "Not set". */
export default function Page() {
  const rows: [string, string, string][] = [
    ['Product name', 'NEXT_PUBLIC_BRAND_NAME', BRAND.name],
    ['Owner name', 'NEXT_PUBLIC_OWNER_NAME', BRAND.owner],
    ['Assistant name', 'NEXT_PUBLIC_AGENT_NAME', BRAND.agent],
    ['Currency', 'NEXT_PUBLIC_CURRENCY', BRAND.currency],
    ['Report name', 'REPORT_BRAND', process.env.REPORT_BRAND || BRAND.name],
    ['Public address', 'PUBLIC_URL', process.env.PUBLIC_URL || ''],
  ];
  return (
    <Fragment key="brand">
      <BrandCard rows={rows} />
    </Fragment>
  );
}
