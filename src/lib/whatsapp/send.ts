// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { getRecord, relatedTo, updateRecord } from "../crm";
import { fileExt, filesOf, readBlob } from "../crmFiles";
import { logChange } from "../crmLog";
import type { CrmRecord } from "../crmTypes";
import { toWhatsApp, type WaNumber } from "../phone";
import { connectionState, dailyLimit, onWhatsApp, sendMedia, sendText, WaError, type Conn, type MediaType, type Sent } from "./client";
import { libraryFile, libraryFiles, readLibraryBlob } from "./library";
import { insertOut, lastOutTo, lastSendAt, sentToday } from "./store";

// One WhatsApp message at a time, sent by the owner from its page: the message's text, with up to five files from the
// lead (its own and its offerings') or the library. WhatsApp bans numbers that message many strangers, so sends are
// paced (20 s apart, a daily cap) and a second message to the same number needs a yes.

const GAP_MS = 20_000;
export const MAX_FILES = 5;
/** WhatsApp's own caption limit is higher; past this the text reads better as its own message. */
const CAPTION_MAX = 1000;
/** Bigger photos and videos go as documents, which WhatsApp takes up to far larger sizes. */
const MEDIA_MAX = 16 * 1024 * 1024;

/** A refusal the route passes on as is. extra: details for the dialog (the last send to this number). */
export class Refused extends Error {
	status: number;
	extra: Record<string, unknown> | null;
	constructor(status: number, message: string, extra: Record<string, unknown> | null = null) {
		super(message);
		this.status = status;
		this.extra = extra;
	}
}

export type FileChoice = { from: "record" | "library"; id: number };
/** A file the dialog offers. where: which record it is on, when not the lead itself. */
export type PickFile = { from: "record" | "library"; id: number; name: string; mime: string | null; size: number | null; url: string; where: string | null };
export type LastSend = { at: number; status: string; replied: boolean };
export type NumberCheck = { exists: boolean } | { error: string };

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const phoneLike = (v: unknown) => typeof v === "string" && !v.includes("@") && (v.match(/\d/g)?.length ?? 0) >= 6;

/** Where a record is ("Austin, TX, USA"): its city and country, else its account's. Fills in a local number's country. */
function whereIs(r: CrmRecord | null): string {
	if (!r) return "";
	const acc = typeof r.data.account === "number" ? getRecord(r.data.account) : null;
	const d = { ...(acc?.data ?? {}), ...r.data };
	return [d.city, d.country].filter(Boolean).join(", ");
}

/** The message, the record it is about, and the number: as typed, else the message's To, else the record's phone. */
function target(messageId: number, typed?: string | null) {
	const m = getRecord(messageId);
	if (!m || m.module !== "messages") throw new Refused(404, "No such message");
	const about = typeof m.data.related === "number" ? getRecord(m.data.related) : null;
	const acc = about && typeof about.data.account === "number" ? getRecord(about.data.account) : null;
	const raw = typed?.trim() || (phoneLike(m.data.to) ? String(m.data.to).trim() : "") || String(about?.data.phone ?? acc?.data.phone ?? "").trim();
	return { m, about, raw, number: toWhatsApp(raw, whereIs(about)) };
}

/** Why the message can't go from here, or null. */
function blockedReason(m: CrmRecord): string | null {
	if (m.data.channel !== "WhatsApp") return "This message's channel isn't WhatsApp";
	const s = m.data.status;
	if (s && s !== "Draft" && s !== "Ready") return `This message is already ${s}`;
	return null;
}

/** The files a message may carry: its own, the lead's and its offerings' (uploaded files, not links), and the library. */
function pickable(m: CrmRecord, about: CrmRecord | null): { lead: PickFile[]; library: PickFile[] } {
	const lead: PickFile[] = [];
	const add = (recordId: number, where: string | null) => {
		for (const f of filesOf(recordId)) if (f.kind === "file") lead.push({ from: "record", id: f.id, name: f.name, mime: f.mime, size: f.size, url: f.url ?? `/api/crm/files/${f.id}`, where });
	};
	if (about) {
		add(about.id, null);
		for (const o of relatedTo(about.id)) if (o.module === "offerings") add(o.id, `Offering: ${o.name}`);
	}
	add(m.id, "This message");
	const library = libraryFiles().map((f): PickFile => ({ from: "library", id: f.id, name: f.name, mime: f.mime, size: f.size, url: f.url, where: null }));
	return { lead, library };
}

const EXT_MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".pdf": "application/pdf" };
function mimeOf(name: string, mime: string | null): string {
	const m = (mime ?? "").toLowerCase().trim();
	if (m === "image/jpg") return "image/jpeg";
	return m && m !== "application/octet-stream" ? m : (EXT_MIME[fileExt(name)] ?? "application/octet-stream");
}
/** JPEG and PNG go as photos and MP4 as a video; anything else (and anything big) as a document that keeps its name. */
const mediaType = (mime: string, size: number | null): MediaType =>
	(size ?? 0) > MEDIA_MAX ? "document" : mime === "image/jpeg" || mime === "image/png" ? "image" : mime === "video/mp4" ? "video" : "document";

const waitSeconds = () => Math.max(0, Math.ceil((lastSendAt() + GAP_MS - Date.now()) / 1000));

async function lookup(digits: string): Promise<NumberCheck> {
	try {
		return { exists: (await onWhatsApp(digits)).exists };
	} catch (e) {
		return { error: errText(e) };
	}
}

export type Compose = {
	message: { id: number; subject: string; body: string; status: string | null; channel: string | null };
	about: { id: number; module: string; name: string } | null;
	/** what the To box starts with */
	to: string;
	number: WaNumber | { error: string };
	/** whether the number has WhatsApp (asked once, only while linked) */
	check: NumberCheck | null;
	/** the CRM's last WhatsApp send to this number */
	last: LastSend | null;
	files: { lead: PickFile[]; library: PickFile[] };
	link: { state: Conn | "unreachable"; error: string | null; sentToday: number; limit: number; waitSeconds: number };
	/** why it can't be sent from here (channel, already sent) */
	blocked: string | null;
};

/** Everything the send dialog shows. */
export async function composeInfo(messageId: number): Promise<Compose> {
	const { m, about, raw, number } = target(messageId);
	let state: Conn | "unreachable";
	let error: string | null = null;
	try {
		state = await connectionState();
	} catch (e) {
		state = "unreachable";
		error = errText(e);
	}
	return {
		message: { id: m.id, subject: m.name, body: String(m.data.body ?? ""), status: (m.data.status as string) ?? null, channel: (m.data.channel as string) ?? null },
		about: about ? { id: about.id, module: about.module, name: about.name } : null,
		to: raw,
		number,
		check: state === "open" && !("error" in number) ? await lookup(number.digits) : null,
		last: "error" in number ? null : lastSend(number.digits),
		files: pickable(m, about),
		link: { state, error, sentToday: sentToday(), limit: dailyLimit(), waitSeconds: waitSeconds() },
		blocked: blockedReason(m),
	};
}

const lastSend = (digits: string): LastSend | null => {
	const l = lastOutTo(digits);
	return l ? { at: l.at, status: l.status, replied: l.replied } : null;
};

/** A number the owner typed in the dialog: read with the lead's country, and looked up on WhatsApp. */
export async function checkNumber(messageId: number, typed: string) {
	const { raw, number } = target(messageId, typed);
	const linked = !("error" in number) && (await connectionState().catch(() => "close" as const)) === "open";
	return { to: raw, number, check: linked && !("error" in number) ? await lookup(number.digits) : null, last: "error" in number ? null : lastSend(number.digits) };
}

const lock = globalThis as unknown as { __waSending?: boolean };

/** Sends a message; one at a time. Returns what went and, when a file failed after the text went, what didn't. */
export async function sendMessage(messageId: number, input: { to?: string | null; files?: FileChoice[]; repeatOk?: boolean }): Promise<{ sent: string[]; failed: string | null }> {
	if (lock.__waSending) throw new Refused(409, "Another WhatsApp message is going out. Try again in a moment.");
	lock.__waSending = true;
	try {
		return await send(messageId, input);
	} finally {
		lock.__waSending = false;
	}
}

type Part = { kind: "text"; text: string } | { kind: MediaType; file: PickFile; mime: string; caption: string | null };
const label = (p: Part) => (p.kind === "text" ? "the text" : p.file.name);
const typing = (text: string) => Math.min(3000, 800 + Math.round(text.length * 15));
const FIRST_STATUS: Record<string, string> = { SERVER_ACK: "sent", DELIVERY_ACK: "delivered", READ: "read", PLAYED: "read" };

async function send(messageId: number, input: { to?: string | null; files?: FileChoice[]; repeatOk?: boolean }) {
	const { m, about, number } = target(messageId, input.to);
	const blocked = blockedReason(m);
	if (blocked) throw new Refused(409, blocked);
	if ("error" in number) throw new Refused(400, number.error);

	const body = String(m.data.body ?? "").trim();
	const seen = new Set<string>();
	const choices = (Array.isArray(input.files) ? input.files : []).filter((c) => {
		const k = `${c?.from}:${c?.id}`;
		return (c?.from === "record" || c?.from === "library") && Number.isInteger(c.id) && !seen.has(k) && !!seen.add(k);
	});
	if (choices.length > MAX_FILES) throw new Refused(400, `Up to ${MAX_FILES} files in one message`);
	if (!body && !choices.length) throw new Refused(400, "Nothing to send: the message has no text and no file is picked");
	const { lead } = pickable(m, about);
	const files = choices.map((c) => {
		const f =
			c.from === "record"
				? lead.find((x) => x.id === c.id)
				: ((l) => (l ? ({ from: "library", id: l.id, name: l.name, mime: l.mime, size: l.size, url: l.url, where: null } as PickFile) : undefined))(libraryFile(c.id));
		if (!f) throw new Refused(400, "A picked file is not this lead's or in the library (it may have been deleted)");
		return f;
	});

	const wait = waitSeconds();
	if (wait > 0) throw new Refused(429, `Wait ${wait} s: WhatsApp messages go at least 20 s apart`);
	const limit = dailyLimit();
	if (sentToday() >= limit) throw new Refused(429, `${limit} WhatsApp messages went today, the daily limit (WHATSAPP_DAILY_LIMIT). More tomorrow.`);
	const prev = lastSend(number.digits);
	if (prev && !input.repeatOk) throw new Refused(409, `${number.display} already got a WhatsApp message from the CRM`, { repeat: prev });
	if ((await connectionState()) !== "open") throw new Refused(409, "WhatsApp isn't linked: link it in Settings, Connect");
	const check = await onWhatsApp(number.digits);
	if (!check.exists) throw new Refused(400, `${number.display} is not on WhatsApp`);

	// One photo or video with a short text goes as one captioned message; otherwise the text first, then the files.
	const typed = files.map((f) => ({ f, mime: mimeOf(f.name, f.mime) })).map(({ f, mime }) => ({ f, mime, kind: mediaType(mime, f.size) }));
	const parts: Part[] =
		typed.length === 1 && typed[0].kind !== "document" && body.length <= CAPTION_MAX
			? [{ kind: typed[0].kind, file: typed[0].f, mime: typed[0].mime, caption: body || null }]
			: [...(body ? [{ kind: "text" as const, text: body }] : []), ...typed.map(({ f, mime, kind }): Part => ({ kind, file: f, mime, caption: null }))];

	const batch = Date.now();
	const done: Part[] = [];
	let failed: string | null = null;
	let unconfirmed = false;
	for (const [i, p] of parts.entries()) {
		try {
			let r: Sent;
			if (p.kind === "text") r = await sendText(number.digits, p.text, typing(p.text), 45_000);
			else {
				const blob = p.file.from === "record" ? readBlob(p.file.id) : readLibraryBlob(p.file.id);
				if (!blob) throw new WaError(`${p.file.name} is missing from the server`, 400);
				r = await sendMedia(number.digits, { type: p.kind, mime: p.mime, fileName: p.file.name, caption: p.caption, bytes: blob.bytes }, 1000, 120_000);
			}
			insertOut({ batch, waId: r.waId, jid: r.jid ?? check.jid, number: number.digits, messageId, recordId: about?.id ?? null, kind: p.kind, fileName: p.kind === "text" ? null : p.file.name, status: FIRST_STATUS[String(r.status).toUpperCase()] ?? "pending" });
			done.push(p);
		} catch (e) {
			// The rest stays unsent, in order: name it so the owner knows what to send again.
			const rest = parts.slice(i + 1).map(label);
			const after = rest.length ? `; not sent after it: ${rest.join(", ")}` : "";
			if (e instanceof WaError && e.timeout) {
				// It may have gone: keep a row so the next try asks first.
				insertOut({ batch, waId: null, jid: check.jid, number: number.digits, messageId, recordId: about?.id ?? null, kind: p.kind, fileName: p.kind === "text" ? null : p.file.name, status: "unconfirmed" });
				unconfirmed = true;
				failed = `WhatsApp did not confirm ${label(p)} in time: check the phone before sending again${after}`;
			} else {
				failed = `${label(p)} did not go: ${errText(e)}${after}`;
				// Kept only once something went, for the message's line. A send where nothing went leaves no trace: it
				// doesn't count toward the day's limit or ask for a yes next time.
				if (done.length) insertOut({ batch, waId: null, jid: check.jid, number: number.digits, messageId, recordId: about?.id ?? null, kind: p.kind, fileName: p.kind === "text" ? null : p.file.name, status: "error", error: failed });
			}
			break;
		}
	}

	if (done.length) {
		updateRecord(messageId, { status: "Sent", sentOn: new Date().toISOString().slice(0, 10), to: number.display });
		const names = done.flatMap((p) => (p.kind === "text" ? [] : [p.file.name]));
		logChange(messageId, `Sent on WhatsApp to ${number.display}${names.length ? ` with ${names.join(", ")}` : ""}`, failed);
	} else if (unconfirmed) logChange(messageId, `WhatsApp did not confirm the send to ${number.display}: check the phone before sending again`);
	if (!done.length) throw new Refused(unconfirmed ? 504 : 502, failed ?? "Nothing was sent");
	return { sent: done.map(label), failed };
}
