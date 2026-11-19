// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { chatItems, deleteChat, getChat } from "@/lib/agent/assistant";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
	const id = Number((await params).id);
	const chat = getChat(id);
	if (!chat) return Response.json({ errors: ["Not found"] }, { status: 404 });
	return Response.json({ chat, items: chatItems(id) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
	deleteChat(Number((await params).id));
	return new Response(null, { status: 204 });
}
