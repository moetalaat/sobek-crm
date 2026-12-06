// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { title } from '@/brand';
import { chatItems, getChat } from '@/lib/agent/assistant';
import { assistantReady, assistantSettings, providerInfos } from '@/lib/settings';
import { AssistantChat } from '@/app/crm/components/assistant/assistant-chat';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Assistant') };

/** The Assistant page (checklist A6): ?chat=<id> is that chat; an unknown or missing id is a new chat. */
export default async function Page({ searchParams }: { searchParams: Promise<{ chat?: string | string[] }> }) {
  const { chat: param } = await searchParams;
  const chat = getChat(Number(Array.isArray(param) ? param[0] : param));
  // A keyed Fragment (the hydration rule); the component keeps its own key, so each chat mounts fresh.
  return (
    <Fragment key="assistant">
      <AssistantChat
        key={chat?.id ?? 'new'}
        chat={chat}
        items={chat ? chatItems(chat.id) : []}
        ready={assistantReady()}
        providers={providerInfos()}
        provider={assistantSettings().provider}
      />
    </Fragment>
  );
}
