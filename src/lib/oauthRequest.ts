// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { getClient, type Client } from "./oauth";

// The parameters of an authorization request, validated the same way by the page and the approve handler.
export const AUTH_PARAMS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;
export type AuthParams = Partial<Record<(typeof AUTH_PARAMS)[number], string>>;

export function readAuthParams(get: (k: string) => string | null | undefined): AuthParams {
	const p: AuthParams = {};
	for (const k of AUTH_PARAMS) {
		const v = get(k);
		if (typeof v === "string" && v) p[k] = v;
	}
	return p;
}

/** A client and redirect URI we may send the browser back to, or an error to show on our own page. */
export function checkAuthRequest(p: AuthParams): { client: Client; redirectUri: string; problem?: string } | { error: string } {
	const client = getClient(p.client_id);
	if (!client) return { error: "This app isn't registered. Remove the connector and add it again." };
	const redirectUri = p.redirect_uri ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : "");
	if (!redirectUri || !client.redirect_uris.includes(redirectUri)) return { error: "This app asked to return to an address it didn't register." };
	if (p.response_type !== "code") return { client, redirectUri, problem: "unsupported_response_type" };
	if (!p.code_challenge || p.code_challenge_method !== "S256") return { client, redirectUri, problem: "invalid_request" };
	return { client, redirectUri };
}

export function backTo(redirectUri: string, q: Record<string, string | undefined>): string {
	const u = new URL(redirectUri);
	for (const [k, v] of Object.entries(q)) if (v !== undefined) u.searchParams.set(k, v);
	return u.toString();
}
