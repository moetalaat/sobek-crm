// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { headers } from 'next/headers';
import { queueSize } from '@/lib/intel/store';
import { baseUrl, connections } from '@/lib/oauth';
import { usableToken } from '@/app/crm/lib/mcp-config';
import { BrowserCard } from '@/app/crm/components/settings/browser-card';
import { ConnectionsCard } from '@/app/crm/components/settings/connections-card';
import { McpCard } from '@/app/crm/components/settings/mcp-card';
import { WhatsAppCard } from '@/app/crm/components/settings/whatsapp-card';
import { WorkerCard } from '@/app/crm/components/settings/worker-card';

export const dynamic = 'force-dynamic';

/** Connect (checklist E2 to E6). The worker is "Running" when it was seen within 120 s of this render. */
export default async function Page() {
  const base = baseUrl(await headers());
  const now = Date.now();
  const q = queueSize();
  const running = q.workerSeen !== null && now - q.workerSeen < 120_000;
  // Each card is a keyed Fragment (the hydration rule).
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Fragment key="mcp">
          <McpCard base={base} token={usableToken(process.env.API_TOKEN)} />
        </Fragment>
        <Fragment key="connections">
          <ConnectionsCard connections={connections()} now={now} />
        </Fragment>
        <Fragment key="whatsapp">
          <WhatsAppCard />
        </Fragment>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <Fragment key="browser">
          <BrowserCard />
        </Fragment>
        <Fragment key="worker">
          <WorkerCard running={running} queued={q.queued} />
        </Fragment>
      </div>
    </div>
  );
}
