// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { json, preflight } from "@/lib/cors";
import { baseUrl } from "@/lib/oauth";

// RFC 8414 metadata for the built-in authorization server.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
	const base = baseUrl(req.headers);
	return json({
		issuer: base,
		authorization_endpoint: `${base}/oauth/authorize`,
		token_endpoint: `${base}/oauth/token`,
		registration_endpoint: `${base}/oauth/register`,
		revocation_endpoint: `${base}/oauth/revoke`,
		response_types_supported: ["code"],
		grant_types_supported: ["authorization_code", "refresh_token"],
		code_challenge_methods_supported: ["S256"],
		token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
		revocation_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
		scopes_supported: ["mcp"],
	});
}

export const OPTIONS = preflight;
