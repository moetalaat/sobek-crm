// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Sign-in for a single operator. The cookie holds HMAC-SHA256(APP_PASSWORD, SESSION_MESSAGE) as hex, never the
// password. Web Crypto only, so middleware can use it.
export const SESSION_COOKIE = "crm_session";
export const SESSION_MESSAGE = "crm-session-v1";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90;

const enc = new TextEncoder();

export async function sessionToken(password: string): Promise<string> {
	const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const sig = await crypto.subtle.sign("HMAC", key, enc.encode(SESSION_MESSAGE));
	return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

export async function isValidSession(value: string | undefined): Promise<boolean> {
	const pw = process.env.APP_PASSWORD;
	if (!pw || !value) return false;
	return safeEqual(value, await sessionToken(pw));
}
