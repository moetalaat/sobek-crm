// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { jidDigits } from "./events";

// Evolution API (https://github.com/evolution-foundation/evolution-api, Apache 2.0) links one WhatsApp number to the
// CRM the way WhatsApp Web does, and sends for it. It runs next to the app and is reached on the
// private network with its API key, directly: WhatsApp traffic leaves from the server, never through the scraping
// proxy. Only the owner's screens call this (the routes check the session first); the agent never does.

/** The one instance (linked number) the CRM uses. */
export const WA_INSTANCE = (process.env.WHATSAPP_INSTANCE?.trim() || "crm").replace(/[^\w-]/g, "") || "crm";
const NEEDED = ["EVOLUTION_URL", "EVOLUTION_API_KEY", "WHATSAPP_HOOK_URL", "WHATSAPP_HOOK_SECRET"] as const;

/** The settings WhatsApp still needs in .env; empty once it is set up. The webhook's secret is a long random string. */
export const waMissing = (): string[] => NEEDED.filter((k) => !process.env[k]?.trim() || (k === "WHATSAPP_HOOK_SECRET" && process.env[k]!.trim().length < 24));
export const waConfigured = () => waMissing().length === 0;

/** The most WhatsApp messages the CRM sends in a day (UTC). */
export function dailyLimit(): number {
	const n = Number(process.env.WHATSAPP_DAILY_LIMIT);
	return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 50;
}

export const hookSecret = () => process.env.WHATSAPP_HOOK_SECRET?.trim() ?? "";
const hookUrl = () => `${(process.env.WHATSAPP_HOOK_URL ?? "").trim().replace(/\/+$/, "")}/api/whatsapp/hook/${hookSecret()}`;

/** A failed call, with a message a person can act on. status: what our route answers; upstream: Evolution's own. */
export class WaError extends Error {
	status: number;
	upstream: number | null;
	timeout: boolean;
	constructor(message: string, status = 502, upstream: number | null = null, timeout = false) {
		super(message);
		this.status = status;
		this.upstream = upstream;
		this.timeout = timeout;
	}
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Evolution's error body ({ response: { message: [...] } }) as one line. */
function evoMessage(body: unknown): string | null {
	const b = obj(body);
	const m = obj(b?.response)?.message ?? b?.message ?? (typeof body === "string" && body.length < 200 && !body.includes("<") ? body : null);
	const out: string[] = [];
	for (const x of Array.isArray(m) ? m : [m]) {
		if (typeof x === "string" && x.trim()) out.push(x.trim().replace(/^Error: /, ""));
		const o = obj(x);
		if (o?.exists === false) out.push(`+${String(o.number ?? "").replace(/\D/g, "")} is not on WhatsApp`);
		else if (o && typeof o.message === "string") out.push(o.message);
	}
	return out.length ? out.join("; ").slice(0, 300) : null;
}

async function evo<T = unknown>(path: string, opts: { method?: "GET" | "POST" | "DELETE"; json?: unknown; timeoutMs?: number } = {}): Promise<T> {
	if (!waConfigured()) throw new WaError(`WhatsApp is not set up: add ${waMissing().join(", ")} to .env`, 503);
	const url = `${process.env.EVOLUTION_URL!.trim().replace(/\/+$/, "")}${path}`;
	let res: Response;
	try {
		res = await fetch(url, {
			method: opts.method ?? (opts.json === undefined ? "GET" : "POST"),
			headers: { apikey: process.env.EVOLUTION_API_KEY!.trim(), ...(opts.json === undefined ? {} : { "content-type": "application/json" }) },
			body: opts.json === undefined ? undefined : JSON.stringify(opts.json),
			cache: "no-store",
			signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
		});
	} catch (e) {
		const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
		throw new WaError(timeout ? "WhatsApp (Evolution API) did not answer in time" : "Can't reach WhatsApp (Evolution API). Is it running?", timeout ? 504 : 502, null, timeout);
	}
	const text = await res.text().catch(() => "");
	let body: unknown = text;
	try {
		body = text ? JSON.parse(text) : null;
	} catch {
		// not JSON: keep the text
	}
	// A wrong key is a 401; a 403 with a message is Evolution refusing the request itself ("already in use").
	if (res.status === 401 || (res.status === 403 && !evoMessage(body))) throw new WaError("Evolution API refused the key: EVOLUTION_API_KEY must match its AUTHENTICATION_API_KEY", 502, res.status);
	if (!res.ok) throw new WaError(evoMessage(body) ?? `WhatsApp (Evolution API) answered ${res.status}`, res.status >= 500 ? 502 : 400, res.status);
	return body as T;
}

export type Conn = "open" | "connecting" | "close";
const conn = (s: unknown): Conn => (s === "open" || s === "connecting" ? s : "close");

type EvoInstance = { name?: string; connectionStatus?: string; ownerJid?: string | null; profileName?: string | null; number?: string | null };

/** The instance as Evolution keeps it, or null before the first link. */
async function instanceInfo(): Promise<EvoInstance | null> {
	try {
		const list = await evo<EvoInstance[]>(`/instance/fetchInstances?instanceName=${WA_INSTANCE}`, { timeoutMs: 8000 });
		return (Array.isArray(list) ? list : []).find((i) => i?.name === WA_INSTANCE) ?? null;
	} catch (e) {
		if (e instanceof WaError && e.upstream === 404) return null;
		throw e;
	}
}

/** The live state of the link (Evolution keeps it in memory; its database can lag). */
export async function connectionState(): Promise<Conn> {
	try {
		const r = await evo<Json>(`/instance/connectionState/${WA_INSTANCE}`, { timeoutMs: 8000 });
		return conn(obj(r?.instance)?.state);
	} catch (e) {
		if (e instanceof WaError && e.upstream === 404) return "close";
		throw e;
	}
}

export type Link = { state: Conn; number: string | null; name: string | null };

/** The linked number: its state, number and WhatsApp name. */
export async function linkStatus(): Promise<Link> {
	const info = await instanceInfo();
	if (!info) return { state: "close", number: null, name: null };
	const state = await connectionState();
	const number = (info.ownerJid ? jidDigits(info.ownerJid) : String(info.number ?? "").replace(/\D/g, "")) || null;
	return { state, number: state === "open" ? number : null, name: state === "open" ? str(info.profileName) : null };
}

// What the linked number does on its own: nothing. No auto-read (the owner reads on the phone), no history sync, no
// groups, calls ring on the phone as usual.
const SETTINGS = { rejectCall: false, msgCall: "", groupsIgnore: true, alwaysOnline: false, readMessages: false, readStatus: false, syncFullHistory: false };
const EVENTS = ["CONNECTION_UPDATE", "QRCODE_UPDATED", "MESSAGES_UPSERT", "MESSAGES_UPDATE"];
const webhook = () => ({ enabled: true, url: hookUrl(), byEvents: false, base64: false, events: EVENTS });

/** Creates the instance the first time; on every link, sets its settings and webhook as this app wants them. */
async function ensureInstance() {
	if (!(await instanceInfo())) await evo("/instance/create", { json: { instanceName: WA_INSTANCE, integration: "WHATSAPP-BAILEYS", qrcode: false, ...SETTINGS, webhook: webhook() }, timeoutMs: 30_000 });
	await evo(`/settings/set/${WA_INSTANCE}`, { json: SETTINGS });
	await evo(`/webhook/set/${WA_INSTANCE}`, { json: { webhook: webhook() } });
}

/** Whether Evolution has let the instance go. It drops it from memory first (fetchInstances by name answers 404),
 *  then from its database (the list without a name), and refuses to create the name again until both are done. */
async function instanceGone(): Promise<boolean> {
	if (await instanceInfo()) return false;
	const all = await evo<EvoInstance[]>("/instance/fetchInstances", { timeoutMs: 8000 });
	return !(Array.isArray(all) ? all : []).some((i) => i?.name === WA_INSTANCE);
}

/** Deletes the instance (Evolution logs it out first) and waits until Evolution has removed it, which it does in the
 *  background. */
async function dropInstance() {
	try {
		await evo(`/instance/delete/${WA_INSTANCE}`, { method: "DELETE", timeoutMs: 20_000 });
	} catch (e) {
		if (!(e instanceof WaError && e.upstream === 404)) throw e;
	}
	for (let i = 0; i < 25; i++) {
		if (await instanceGone()) return;
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new WaError("WhatsApp (Evolution API) is still closing the last link: try again in a minute", 504);
}

export type Qr = { base64: string | null; code: string | null; pairingCode: string | null };

/** Starts linking from the beginning and returns the first code. Evolution keeps a link's phone number, its last
 *  pairing code and its count of codes on the instance, even after a logout, and hands them back on the next link (a
 *  stale code the phone refuses), so a link that isn't open starts from a new instance. With the phone's number,
 *  WhatsApp gives a pairing code to type on the phone instead of scanning. */
export async function connect(number?: string | null): Promise<{ state: Conn; qr: Qr | null }> {
	if ((await connectionState()) !== "open" && !(await instanceGone())) await dropInstance();
	await ensureInstance();
	const q = number ? `?number=${encodeURIComponent(number)}` : "";
	const r = obj(await evo(`/instance/connect/${WA_INSTANCE}${q}`, { timeoutMs: 30_000 })) ?? {};
	if (r.error === true) throw new WaError(String(r.message ?? "WhatsApp could not start linking").replace(/^Error: /, "").slice(0, 300));
	const inst = obj(r.instance);
	if (inst && (inst.state ?? inst.status)) return { state: conn(inst.state ?? inst.status), qr: null };
	const qr = { base64: str(r.base64), code: str(r.code), pairingCode: number ? str(r.pairingCode) : null };
	return { state: "connecting", qr: qr.base64 || qr.code || qr.pairingCode ? qr : null };
}

/** Unlinks the number (or stops a link in progress). Already unlinked counts as done. */
export async function logout(): Promise<void> {
	try {
		await evo(`/instance/logout/${WA_INSTANCE}`, { method: "DELETE", timeoutMs: 20_000 });
	} catch (e) {
		if (e instanceof WaError && e.upstream === 404) return;
		if ((await connectionState().catch(() => null)) === "close") return;
		throw e;
	}
}

/** Whether a number has WhatsApp, and the chat id WhatsApp uses for it. */
export async function onWhatsApp(digits: string): Promise<{ exists: boolean; jid: string | null }> {
	const r = await evo<unknown[]>(`/chat/whatsappNumbers/${WA_INSTANCE}`, { json: { numbers: [digits] }, timeoutMs: 15_000 });
	const hit = obj(Array.isArray(r) ? r[0] : null);
	return { exists: hit?.exists === true, jid: str(hit?.jid) };
}

/** What WhatsApp gave back for one sent message: its id (receipts come by it), the chat id and the first status. */
export type Sent = { waId: string | null; jid: string | null; status: string | null };
const sentOf = (r: unknown): Sent => {
	const o = obj(r);
	const key = obj(o?.key);
	return { waId: str(key?.id), jid: str(key?.remoteJid), status: str(o?.status) };
};

/** delayMs: WhatsApp shows "typing..." this long before the message goes. */
export async function sendText(digits: string, text: string, delayMs: number, timeoutMs: number): Promise<Sent> {
	return sentOf(await evo(`/message/sendText/${WA_INSTANCE}`, { json: { number: digits, text, delay: delayMs, linkPreview: true }, timeoutMs }));
}

export type MediaType = "image" | "video" | "document";

export async function sendMedia(digits: string, m: { type: MediaType; mime: string; fileName: string; caption?: string | null; bytes: Buffer }, delayMs: number, timeoutMs: number): Promise<Sent> {
	const json = { number: digits, mediatype: m.type, mimetype: m.mime, fileName: m.fileName, ...(m.caption ? { caption: m.caption } : {}), media: m.bytes.toString("base64"), delay: delayMs };
	return sentOf(await evo(`/message/sendMedia/${WA_INSTANCE}`, { json, timeoutMs }));
}
