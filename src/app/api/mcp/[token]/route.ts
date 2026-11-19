// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { timingSafeEqual } from "node:crypto";
import { handleMcp } from "@/lib/mcpHandle";

// MCP with the token in the path, for clients that run on the owner's computer (coding agents, desktop configs).
// Hosted connectors use /mcp with OAuth instead. A wrong token answers 404 so the endpoint reveals nothing.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function allowed(token: string): boolean {
	const want = process.env.API_TOKEN;
	if (!want || want.length < 32) return false;
	const a = Buffer.from(token);
	const b = Buffer.from(want);
	return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: Request, { params }: { params: Promise<{ token: string }> }) {
	if (!allowed((await params).token)) return new Response("Not found", { status: 404 });
	return handleMcp(req);
}

export { handle as GET, handle as POST, handle as DELETE };
