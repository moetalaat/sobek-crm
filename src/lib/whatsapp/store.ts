// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { db } from "../db";
import { readSetting, writeSetting } from "../settings";
import type { WaLine, WaStatusLine } from "../crmTypes";
import { toWhatsApp } from "../phone";
import type { Conn, Qr } from "./client";

// What the CRM keeps of WhatsApp: one row per part it sent (the text, each file) with WhatsApp's id, so receipts and
// replies find their message; one row per reply, for its id only (the text goes into a note on the lead). Evolution
// itself keeps no messages. The link's state is in app_settings; the QR code only in memory.

type Row = {
	id: number;
	dir: "out" | "in";
	batch: number | null;
	wa_id: string | null;
	jid: string | null;
	number: string;
	message_id: number | null;
	record_id: number | null;
	kind: string;
	file_name: string | null;
	status: string;
	error: string | null;
	at: number;
	updated_at: number;
};
export type OutRow = Row;

const RANK: Record<string, number> = { error: -1, unconfirmed: 0, pending: 0, sent: 1, delivered: 2, read: 3 };
const rank = (s: string) => RANK[s] ?? 0;

// A receipt can arrive before the send's own answer has been stored; it waits here for a minute.
const mem = globalThis as unknown as { __waEarly?: Map<string, { status: string; at: number }>; __waQr?: (Qr & { at: number }) | null };
const early = () => (mem.__waEarly ??= new Map());

/** One part the CRM sent. A part that failed to go (after an earlier part went) is kept too, as status "error" with
 *  no WhatsApp id, so the message's line can say what didn't go. */
export function insertOut(r: { batch: number; waId: string | null; jid: string | null; number: string; messageId: number; recordId: number | null; kind: string; fileName?: string | null; status: string; error?: string | null }) {
	const now = Date.now();
	let status = r.status;
	const e = r.waId ? early().get(r.waId) : undefined;
	if (e && r.waId) {
		early().delete(r.waId);
		if (rank(e.status) > rank(status)) status = e.status;
	}
	db()
		.prepare("INSERT OR IGNORE INTO wa_messages (dir, batch, wa_id, jid, number, message_id, record_id, kind, file_name, status, error, at, updated_at) VALUES ('out', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
		.run(r.batch, r.waId, r.jid, r.number, r.messageId, r.recordId, r.kind, r.fileName ?? null, status, r.error ?? null, now, now);
}

/** Moves a sent part's status forward (never back). Returns the row when it changed. */
export function raiseStatus(waId: string, status: string): OutRow | null {
	const row = db().prepare("SELECT * FROM wa_messages WHERE wa_id = ? AND dir = 'out'").get(waId) as unknown as Row | undefined;
	if (!row) {
		const m = early();
		const now = Date.now();
		for (const [k, v] of m) if (now - v.at > 60_000) m.delete(k);
		if (m.size < 500 && rank(status) > rank(m.get(waId)?.status ?? "pending")) m.set(waId, { status, at: now });
		return null;
	}
	const moves = status === "error" ? rank(row.status) < rank("delivered") && row.status !== "error" : rank(status) > rank(row.status);
	if (!moves) return null;
	const error = status === "error" ? "WhatsApp could not deliver it" : null;
	db().prepare("UPDATE wa_messages SET status = ?, error = ?, updated_at = ? WHERE id = ?").run(status, error, Date.now(), row.id);
	return { ...row, status, error };
}

/** The CRM's latest WhatsApp send to a number, and whether the number wrote back since. */
export function lastOutTo(number: string): { at: number; status: string; messageId: number | null; replied: boolean } | null {
	const r = db().prepare("SELECT * FROM wa_messages WHERE dir = 'out' AND number = ? ORDER BY at DESC, id DESC LIMIT 1").get(number) as unknown as Row | undefined;
	if (!r) return null;
	const reply = db().prepare("SELECT 1 FROM wa_messages WHERE dir = 'in' AND number = ? AND at >= ? LIMIT 1").get(number, r.at);
	return { at: r.at, status: r.status, messageId: r.message_id, replied: !!reply };
}

/** The newest part the CRM sent to whoever wrote: by phone number, or by chat id when WhatsApp hides the number. */
export function matchOut(from: { phone: string | null; jid: string; lid: string | null }): OutRow | null {
	const conds: string[] = [];
	const args: string[] = [];
	if (from.phone) {
		conds.push("number = ?");
		args.push(from.phone);
	}
	for (const j of new Set([from.jid, from.lid].filter((x): x is string => !!x))) {
		conds.push("jid = ?");
		args.push(j);
	}
	if (!conds.length) return null;
	return (db().prepare(`SELECT * FROM wa_messages WHERE dir = 'out' AND (${conds.join(" OR ")}) ORDER BY at DESC, id DESC LIMIT 1`).get(...args) as unknown as Row | undefined) ?? null;
}

/** Records a reply's id; false when it was seen before (WhatsApp and Evolution may repeat an event). */
export function insertIn(r: { waId: string; jid: string; number: string; messageId: number | null; recordId: number | null; at: number }): boolean {
	const res = db()
		.prepare("INSERT OR IGNORE INTO wa_messages (dir, wa_id, jid, number, message_id, record_id, kind, status, at, updated_at) VALUES ('in', ?, ?, ?, ?, ?, 'reply', 'received', ?, ?)")
		.run(r.waId, r.jid, r.number, r.messageId, r.recordId, r.at, Date.now());
	return Number(res.changes) > 0;
}

const dayStart = () => {
	const d = new Date();
	d.setUTCHours(0, 0, 0, 0);
	return d.getTime();
};

/** Messages sent today (UTC): a text with its files is one. */
export function sentToday(): number {
	return (db().prepare("SELECT COUNT(DISTINCT batch) AS n FROM wa_messages WHERE dir = 'out' AND at >= ?").get(dayStart()) as { n: number }).n;
}

export function lastSendAt(): number {
	return (db().prepare("SELECT MAX(at) AS at FROM wa_messages WHERE dir = 'out'").get() as { at: number | null }).at ?? 0;
}

/** A message's latest WhatsApp send as its page shows it. */
export function waLine(messageId: number): WaLine | null {
	const last = db().prepare("SELECT batch FROM wa_messages WHERE dir = 'out' AND message_id = ? ORDER BY id DESC LIMIT 1").get(messageId) as { batch: number | null } | undefined;
	if (!last) return null;
	const rows = db().prepare("SELECT * FROM wa_messages WHERE dir = 'out' AND message_id = ? AND batch IS ? ORDER BY id").all(messageId, last.batch) as unknown as Row[];
	if (!rows.length) return null;
	// The message as a whole is as far as its least advanced part that went; a part that failed to go is the error.
	const went = rows.filter((r) => r.wa_id || r.status !== "error");
	const worst = (went.length ? went : rows).reduce((a, b) => (rank(b.status) < rank(a.status) ? b : a));
	const replied = !!db().prepare("SELECT 1 FROM wa_messages WHERE dir = 'in' AND message_id = ? LIMIT 1").get(messageId);
	const n = toWhatsApp(`+${rows[0].number}`);
	return {
		to: "error" in n ? `+${rows[0].number}` : n.display,
		status: worst.status as WaStatusLine,
		at: rows[0].at,
		updatedAt: Math.max(...rows.map((r) => r.updated_at)),
		parts: rows.length,
		error: rows.find((r) => r.error)?.error ?? null,
		replied,
	};
}

// ---------- the link

/** What the webhook last said about the link. reason: WhatsApp's code when it closed (401 logged out, 403 banned...). */
export type LinkState = { state: Conn; number: string | null; name: string | null; reason: number | null; at: number };

export function savedLink(): LinkState | null {
	try {
		const v = readSetting("whatsapp.link");
		return v ? (JSON.parse(v) as LinkState) : null;
	} catch {
		return null;
	}
}

export function saveLink(s: Omit<LinkState, "at">) {
	writeSetting("whatsapp.link", JSON.stringify({ ...s, at: Date.now() }));
}

/** The QR (or pairing code) showing while linking. Memory only: never written anywhere. */
export const currentQr = (): (Qr & { at: number }) | null => (mem.__waQr && Date.now() - mem.__waQr.at < 60_000 ? mem.__waQr : null);
export function setQr(q: Qr) {
	mem.__waQr = q.base64 || q.code || q.pairingCode ? { ...q, at: Date.now() } : null;
}
export const clearQr = () => {
	mem.__waQr = null;
};
