// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { BRAND } from "@/brand";
import { json, preflight } from "@/lib/cors";
import { baseUrl } from "@/lib/oauth";

// RFC 9728: where hosted MCP clients learn which authorization server protects /mcp.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
	const base = baseUrl(req.headers);
	return json({ resource: `${base}/mcp`, authorization_servers: [base], scopes_supported: ["mcp"], bearer_methods_supported: ["header"], resource_name: BRAND.name });
}

export const OPTIONS = preflight;
