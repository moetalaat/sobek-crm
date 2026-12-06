// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment, type ReactNode } from 'react';
import { Settings } from 'lucide-react';
import { title } from '@/brand';
import { profileBlank } from '@/lib/settings';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { SettingsTabs } from '@/app/crm/components/settings/settings-tabs';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Settings') };

/** Settings (checklist E1): the header and the line tabs, a route per tab. The Profile tab shows a dot while it is blank. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader icon={Settings} title="Settings" />
      <div className="container-fluid py-5">
        {/* Keyed Fragment (the hydration rule), as in the CRM shell's layout. */}
        <Fragment key="settings-tabs">
          <SettingsTabs blank={profileBlank()} />
        </Fragment>
        <div className="mt-5">{children}</div>
      </div>
    </>
  );
}
