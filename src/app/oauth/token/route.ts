// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { json, preflight } from "@/lib/cors";
import { clientSecretOk, exchangeCode, exchangeRefresh, getClient } from "@/lib/oauth";

// Token endpoint: authorization_code (with PKCE) and refresh_token (rotated on every use).
export const dynamic = "force-dynamic";

const err = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);

export async function POST(req: Request) {
	const form = await req.formData().catch(() => null);
	if (!form) return err("invalid_request", "Expected a form body");
	const v = (k: string) => {
		const x = form.get(k);
		return typeof x === "string" && x ? x : null;
	};
	// Client credentials: form fields, or HTTP Basic.
	let clientId = v("client_id");
	let secret = v("client_secret");
	const basic = req.headers.get("authorization");
	if (basic?.startsWith("Basic ")) {
		const [id, s] = Buffer.from(basic.slice(6), "base64").toString().split(":");
		clientId = decodeURIComponent(id ?? "");
		secret = decodeURIComponent(s ?? "");
	}
	const client = getClient(clientId);
	if (!client || !clientSecretOk(client, secret)) return err("invalid_client", "Unknown client or wrong secret", 401);

	const grant = v("grant_type");
	if (grant === "authorization_code") {
		const code = v("code");
		const verifier = v("code_verifier");
		if (!code || !verifier) return err("invalid_request", "code and code_verifier are required");
		const t = exchangeCode({ code, clientId: client.client_id, redirectUri: v("redirect_uri"), verifier });
		return t ? json(t) : err("invalid_grant", "Invalid or expired authorization code");
	}
	if (grant === "refresh_token") {
		const refresh = v("refresh_token");
		if (!refresh) return err("invalid_request", "refresh_token is required");
		const t = exchangeRefresh(refresh, client.client_id);
		return t ? json(t) : err("invalid_grant", "Invalid or expired refresh token");
	}
	return err("unsupported_grant_type", "Use authorization_code or refresh_token");
}

export const OPTIONS = preflight;
