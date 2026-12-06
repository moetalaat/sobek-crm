// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { guideText } from '@/lib/settings';
import { GuideEditor } from '@/app/crm/components/settings/guide-editor';

export const dynamic = 'force-dynamic';

export default function Page() {
  const g = guideText('playbook');
  // Keyed Fragment (the hydration rule). The editor stays mounted across a save; after a Reset it takes the default text.
  return (
    <Fragment key="guide-playbook">
      <GuideEditor name="playbook" text={g.text} custom={g.custom} />
    </Fragment>
  );
}
