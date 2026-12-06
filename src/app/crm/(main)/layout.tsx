// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment, type ReactNode } from 'react';
import { counts, niches } from '@/lib/crm';
import { currentNiche } from '@/lib/crmScope';
import { assistantReady, assistantSettings, providerInfos } from '@/lib/settings';
import { CrmShell } from '@/app/crm/components/shell/crm-shell';

// Every CRM screen except the assistant page: the shell with the niche scope, the nav counts and the chat sheet.
export default async function CrmMainLayout({ children }: { children: ReactNode }) {
  const niche = await currentNiche();
  // Keyed, so the Fragment reaches the client and takes this layout's slot in Next's list of children: React 19.2
  // forgets the slot of a listed component whose code was still loading when hydration reached it (fixed in 19.3),
  // and then every useId under the shell (header, sidebar, page) differs from the server's.
  return (
    <Fragment key="crm-shell">
      <CrmShell
        niche={niche}
        niches={niches()}
        counts={counts(niche)}
        providers={providerInfos()}
        provider={assistantSettings().provider}
        ready={assistantReady()}
      >
        {children}
      </CrmShell>
    </Fragment>
  );
}
