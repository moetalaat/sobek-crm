// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { CORS, preflight } from "@/lib/cors";
import { handleMcp } from "@/lib/mcpHandle";
import { baseUrl, verifyAccess } from "@/lib/oauth";

// MCP for hosted connectors: needs an OAuth access token from /oauth/token. A 401 points the client at the
// protected-resource metadata, which starts the sign-in flow.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function handle(req: Request) {
	const auth = req.headers.get("authorization") ?? "";
	const t = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
	if (!t || !verifyAccess(t)) {
		const meta = `${baseUrl(req.headers)}/.well-known/oauth-protected-resource/mcp`;
		return new Response(JSON.stringify({ error: "invalid_token", error_description: "Sign in to connect" }), {
			status: 401,
			headers: { "content-type": "application/json", "www-authenticate": `Bearer error="invalid_token", resource_metadata="${meta}"`, ...CORS },
		});
	}
	const res = await handleMcp(req);
	for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
	return res;
}

export { handle as GET, handle as POST, handle as DELETE };
export const OPTIONS = preflight;
