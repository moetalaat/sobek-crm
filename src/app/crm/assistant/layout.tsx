// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment, type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { listChats } from '@/lib/agent/assistant';
import { providerInfos } from '@/lib/settings';
import { AssistantFrame } from '@/app/crm/components/assistant/assistant-frame';
import { TZ_COOKIE, safeZone } from '@/app/crm/lib/time';

// The Assistant page is outside (main): the AI frame, with its chat list, instead of the CRM shell and its chat sheet.
export default async function AssistantLayout({ children }: { children: ReactNode }) {
  const tz = safeZone((await cookies()).get(TZ_COOKIE)?.value);
  const now = Date.now();
  // Keyed, so the Fragment reaches the client and takes this layout's slot (React 19.2 hydration rule, fixed in 19.3).
  return (
    <Fragment key="assistant-frame">
      <AssistantFrame chats={listChats()} providers={providerInfos()} now={now} tz={tz}>
        {children}
      </AssistantFrame>
    </Fragment>
  );
}
