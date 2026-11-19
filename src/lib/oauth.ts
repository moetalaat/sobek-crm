// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "./db";

// OAuth 2.1 for hosted MCP connectors (dynamic client registration, PKCE S256, rotating refresh tokens).
// Single owner: authorising a connector asks for the app password. Only hashes of codes and tokens are stored.

export const ACCESS_TTL = 30 * 24 * 3600; // seconds
const REFRESH_TTL = 180 * 24 * 3600;
const CODE_TTL = 5 * 60;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");

export type Client = { client_id: string; client_name?: string; redirect_uris: string[]; token_endpoint_auth_method: string; secretHash?: string };

/** The address the outside world uses: PUBLIC_URL, else the forwarded host (a tunnel), else the request host. */
export function baseUrl(h: Headers): string {
	if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, "");
	const host = h.get("x-forwarded-host") ?? h.get("host") ?? "127.0.0.1:3000";
	const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);
	const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
	return `${proto.split(",")[0]}://${host}`;
}

export function registerClient(meta: Record<string, unknown>): { client: Record<string, unknown> } | { error: string } {
	const uris = Array.isArray(meta.redirect_uris) ? meta.redirect_uris.filter((u): u is string => typeof u === "string") : [];
	if (!uris.length) return { error: "redirect_uris is required" };
	for (const u of uris) {
		try {
			const x = new URL(u);
			if (x.protocol !== "https:" && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(x.hostname) && x.protocol === "http:") return { error: `redirect_uri must be https or loopback: ${u}` };
		} catch {
			return { error: `Invalid redirect_uri: ${u}` };
		}
	}
	const method = meta.token_endpoint_auth_method === "client_secret_basic" || meta.token_endpoint_auth_method === "client_secret_post" ? meta.token_endpoint_auth_method : "none";
	const id = randomUUID();
	const secret = method === "none" ? undefined : token();
	const name = typeof meta.client_name === "string" ? meta.client_name.slice(0, 120) : undefined;
	const stored: Client = { client_id: id, client_name: name, redirect_uris: uris, token_endpoint_auth_method: method, ...(secret ? { secretHash: hash(secret) } : {}) };
	db().prepare("INSERT INTO oauth_clients (id, name, meta, created_at) VALUES (?, ?, ?, ?)").run(id, name ?? null, JSON.stringify(stored), Date.now());
	return {
		client: {
			...meta,
			client_id: id,
			client_id_issued_at: Math.floor(Date.now() / 1000),
			redirect_uris: uris,
			token_endpoint_auth_method: method,
			grant_types: ["authorization_code", "refresh_token"],
			response_types: ["code"],
			...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
		},
	};
}

export function getClient(id: string | null | undefined): Client | null {
	if (!id) return null;
	const r = db().prepare("SELECT meta FROM oauth_clients WHERE id = ?").get(id) as { meta: string } | undefined;
	return r ? (JSON.parse(r.meta) as Client) : null;
}

export function clientSecretOk(c: Client, secret: string | null): boolean {
	if (!c.secretHash) return true;
	if (!secret) return false;
	const a = Buffer.from(hash(secret));
	const b = Buffer.from(c.secretHash);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function issueCode(p: { clientId: string; redirectUri: string; challenge: string; scope: string | null; resource: string | null }): string {
	const code = token();
	db().prepare("DELETE FROM oauth_codes WHERE expires_at < ?").run(Date.now());
	db().prepare("INSERT INTO oauth_codes (hash, client_id, redirect_uri, challenge, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(hash(code), p.clientId, p.redirectUri, p.challenge, p.scope, p.resource, Date.now() + CODE_TTL * 1000);
	return code;
}

function issueTokens(clientId: string, scope: string | null, resource: string | null) {
	const access = token();
	const refresh = token();
	const now = Date.now();
	const ins = db().prepare("INSERT INTO oauth_tokens (hash, kind, client_id, scope, resource, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
	ins.run(hash(access), "access", clientId, scope, resource, now + ACCESS_TTL * 1000, now);
	ins.run(hash(refresh), "refresh", clientId, scope, resource, now + REFRESH_TTL * 1000, now);
	db().prepare("DELETE FROM oauth_tokens WHERE expires_at < ?").run(now);
	return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL, refresh_token: refresh, scope: scope ?? "mcp" };
}

export function exchangeCode(p: { code: string; clientId: string; redirectUri: string | null; verifier: string }) {
	const h = hash(p.code);
	const r = db().prepare("SELECT * FROM oauth_codes WHERE hash = ?").get(h) as { client_id: string; redirect_uri: string; challenge: string; scope: string | null; resource: string | null; expires_at: number } | undefined;
	db().prepare("DELETE FROM oauth_codes WHERE hash = ?").run(h);
	if (!r || r.expires_at < Date.now() || r.client_id !== p.clientId) return null;
	if (p.redirectUri && p.redirectUri !== r.redirect_uri) return null;
	const challenge = createHash("sha256").update(p.verifier).digest("base64url");
	if (challenge !== r.challenge) return null;
	return issueTokens(r.client_id, r.scope, r.resource);
}

export function exchangeRefresh(refresh: string, clientId: string) {
	const h = hash(refresh);
	const r = db().prepare("SELECT client_id, scope, resource, expires_at FROM oauth_tokens WHERE hash = ? AND kind = 'refresh'").get(h) as { client_id: string; scope: string | null; resource: string | null; expires_at: number } | undefined;
	if (!r || r.client_id !== clientId || r.expires_at < Date.now()) return null;
	db().prepare("DELETE FROM oauth_tokens WHERE hash = ?").run(h);
	return issueTokens(r.client_id, r.scope, r.resource);
}

/** The client id behind a live access token, or null. */
export function verifyAccess(t: string): string | null {
	const h = hash(t);
	const r = db().prepare("SELECT client_id, expires_at FROM oauth_tokens WHERE hash = ? AND kind = 'access'").get(h) as { client_id: string; expires_at: number } | undefined;
	if (!r || r.expires_at < Date.now()) return null;
	db().prepare("UPDATE oauth_tokens SET last_used = ? WHERE hash = ?").run(Date.now(), h);
	return r.client_id;
}

export function revokeToken(t: string) {
	db().prepare("DELETE FROM oauth_tokens WHERE hash = ?").run(hash(t));
}

export type Connection = { id: string; name: string; connected: number; lastUsed: number | null };

/** Connectors that still hold a live token. */
export function connections(): Connection[] {
	const rows = db()
		.prepare(
			`SELECT c.id, c.name, MIN(t.created_at) AS connected, MAX(t.last_used) AS last_used FROM oauth_clients c
			 JOIN oauth_tokens t ON t.client_id = c.id AND t.expires_at > ? GROUP BY c.id ORDER BY connected DESC`,
		)
		.all(Date.now()) as { id: string; name: string | null; connected: number; last_used: number | null }[];
	return rows.map((r) => ({ id: r.id, name: r.name || "Unnamed app", connected: r.connected, lastUsed: r.last_used }));
}

export function disconnect(clientId: string) {
	db().prepare("DELETE FROM oauth_clients WHERE id = ?").run(clientId);
}
