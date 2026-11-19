// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title } from "@/brand";
import { Assistant } from "@/components/crm/Assistant";
import { chatItems, getChat, listChats } from "@/lib/agent/assistant";
import { assistantReady, assistantSettings, providerInfos } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: title("Assistant") };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ chat?: string }> }) {
	const { chat } = await searchParams;
	const c = chat ? getChat(Number(chat)) : null;
	return <Assistant key={c?.id ?? "new"} chats={listChats()} chat={c} initial={c ? chatItems(c.id) : []} ready={assistantReady()} providers={providerInfos()} current={assistantSettings().provider} />;
}
