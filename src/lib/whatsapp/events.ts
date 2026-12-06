// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// What Evolution API posts to the webhook, turned into the few things the CRM acts on: the connection's state, a new
// QR code, a delivery or read receipt on one of our messages, and an incoming message. Everything else (groups,
// status updates, the owner's own messages, protocol noise) is ignored here, before anything is stored. Pure (no app
// imports), so node --test can run it directly.

export type WaStatus = "pending" | "sent" | "delivered" | "read" | "error";

export type WaEvent =
	| { type: "connection"; state: "open" | "connecting" | "close"; number: string | null; name: string | null; reason: number | null }
	| { type: "qr"; base64: string | null; code: string | null; pairingCode: string | null }
	| { type: "receipt"; waId: string; status: WaStatus }
	| { type: "incoming"; waId: string; jid: string; lid: string | null; phone: string | null; name: string | null; text: string; at: number }
	| { type: "ignore"; why: string };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const ignore = (why: string): WaEvent => ({ type: "ignore", why });

/** The digits of a JID's user part: "201001234567:12@s.whatsapp.net" -> "201001234567". */
export const jidDigits = (jid: string) => jid.split("@")[0].split(":")[0].replace(/\D/g, "");
const isPhoneJid = (j: unknown): j is string => typeof j === "string" && /@s\.whatsapp\.net$/.test(j);
const isLid = (j: unknown): j is string => typeof j === "string" && /@lid$/.test(j);

const STATUS_NAMES: Record<string, WaStatus> = {
	ERROR: "error",
	PENDING: "pending",
	SERVER_ACK: "sent",
	DELIVERY_ACK: "delivered",
	READ: "read",
	PLAYED: "read",
};
// Baileys' own numbers: 0 error, 1 pending, 2 server ack, 3 delivered, 4 read, 5 played.
const STATUS_NUMBERS: WaStatus[] = ["error", "pending", "sent", "delivered", "read", "read"];

function statusOf(v: unknown): WaStatus | null {
	if (typeof v === "number") return STATUS_NUMBERS[v] ?? null;
	if (typeof v === "string") return STATUS_NAMES[v.toUpperCase()] ?? (/^\d$/.test(v) ? (STATUS_NUMBERS[Number(v)] ?? null) : null);
	return null;
}

/** Seconds (a number, a string or protobuf's {low, high}) to milliseconds. */
function timeOf(v: unknown): number | null {
	let n: number | null = null;
	if (typeof v === "number") n = v;
	else if (typeof v === "string" && /^\d+$/.test(v)) n = Number(v);
	else {
		const o = obj(v);
		if (o && typeof o.low === "number") n = (typeof o.high === "number" ? o.high : 0) * 2 ** 32 + (o.low >>> 0);
	}
	if (n === null || !Number.isFinite(n) || n <= 0) return null;
	return n < 1e12 ? n * 1000 : n;
}

// Keys that come with a message but say nothing a person wrote.
const NOISE = new Set(["protocolMessage", "senderKeyDistributionMessage", "messageContextInfo", "pollUpdateMessage", "keepInChatMessage", "pinInChatMessage", "encReactionMessage"]);
const WRAPPERS = ["ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension", "documentWithCaptionMessage"];

/** The text of a message, or a short placeholder for media; null when there is nothing a person wrote. */
function describe(m: Obj | null, depth = 0): string | null {
	if (!m || depth > 4) return null;
	for (const w of WRAPPERS) {
		const inner = obj(obj(m[w])?.message);
		if (inner) return describe(inner, depth + 1);
	}
	const conversation = str(m.conversation);
	if (conversation) return conversation;
	const ext = str(obj(m.extendedTextMessage)?.text);
	if (ext) return ext;
	const caption = (x: Obj | null) => {
		const c = str(x?.caption);
		return c ? ` ${c}` : "";
	};
	const media = (key: string) => obj(m[key]);
	if (media("imageMessage")) return `[image]${caption(media("imageMessage"))}`;
	if (media("videoMessage")) return `[video]${caption(media("videoMessage"))}`;
	if (media("ptvMessage")) return "[video note]";
	if (media("audioMessage")) return media("audioMessage")?.ptt ? "[voice note]" : "[audio]";
	const doc = media("documentMessage");
	if (doc) return `[document${str(doc.fileName) ? `: ${str(doc.fileName)}` : ""}]${caption(doc)}`;
	if (media("stickerMessage")) return "[sticker]";
	if (media("locationMessage")) return "[location]";
	if (media("liveLocationMessage")) return "[live location]";
	const contact = media("contactMessage");
	if (contact) return `[contact${str(contact.displayName) ? `: ${str(contact.displayName)}` : ""}]`;
	if (media("contactsArrayMessage")) return "[contacts]";
	const reaction = media("reactionMessage");
	if (reaction) return str(reaction.text) ? `[reaction ${str(reaction.text)}]` : null;
	if (media("pollCreationMessage") || media("pollCreationMessageV2") || media("pollCreationMessageV3")) return "[poll]";
	const picked = str(media("buttonsResponseMessage")?.selectedDisplayText) ?? str(media("templateButtonReplyMessage")?.selectedDisplayText) ?? str(media("listResponseMessage")?.title);
	if (picked) return picked;
	return Object.keys(m).some((k) => !NOISE.has(k)) ? "[message]" : null;
}

function incoming(item: Obj, now: number): WaEvent {
	const key = obj(item.key) ?? {};
	const id = str(key.id);
	if (!id) return ignore("no message id");
	if (key.fromMe === true) return ignore("sent by this number");
	const remote = str(key.remoteJid);
	if (!remote) return ignore("no chat");
	if (/@g\.us$/.test(remote)) return ignore("group");
	if (/@broadcast$/.test(remote)) return ignore("status or broadcast");
	if (/@newsletter$/.test(remote)) return ignore("channel");
	// WhatsApp may address a chat by LID (@lid) instead of the phone number. Evolution swaps in the phone JID
	// (remoteJidAlt) when it knows it; check the other key fields too.
	const candidates = [key.remoteJid, key.remoteJidAlt, key.senderPn];
	const phoneJid = candidates.find(isPhoneJid) ?? null;
	const lid = [key.remoteJid, key.remoteJidAlt].find(isLid) ?? null;
	const text = describe(obj(item.message));
	if (!text) return ignore("nothing a person wrote");
	return {
		type: "incoming",
		waId: id,
		jid: phoneJid ?? remote,
		lid,
		phone: phoneJid ? jidDigits(phoneJid) : null,
		name: str(item.pushName),
		text: text.slice(0, 4000),
		at: timeOf(item.messageTimestamp) ?? now,
	};
}

function receipt(item: Obj): WaEvent {
	const key = obj(item.key);
	const id = str(item.keyId) ?? str(key?.id);
	if (!id) return ignore("no message id");
	const fromMe = item.fromMe ?? key?.fromMe;
	if (fromMe !== true) return ignore("a receipt on someone else's message");
	const status = statusOf(item.status ?? obj(item.update)?.status);
	return status ? { type: "receipt", waId: id, status } : ignore("not a delivery status");
}

function connection(d: Obj): WaEvent {
	const s = str(d.state);
	const state = s === "open" || s === "connecting" ? s : "close";
	const wuid = str(d.wuid);
	const reason = Number(d.statusReason);
	return { type: "connection", state, number: wuid ? jidDigits(wuid) || null : null, name: str(d.profileName), reason: Number.isFinite(reason) && d.statusReason != null ? reason : null };
}

function qr(d: Obj): WaEvent {
	const q = obj(d.qrcode) ?? d;
	return { type: "qr", base64: str(q.base64), code: str(q.code), pairingCode: str(q.pairingCode) };
}

/** Evolution's webhook body to the events the CRM acts on. `instance`: events of any other instance are ignored. */
export function parseEvent(body: unknown, opts: { instance?: string; now?: number } = {}): WaEvent[] {
	const b = obj(body);
	if (!b) return [];
	const now = opts.now ?? Date.now();
	const event = String(b.event ?? "").toLowerCase().replace(/_/g, ".");
	if (opts.instance && b.instance != null && b.instance !== opts.instance) return [ignore("another instance")];
	const items = (Array.isArray(b.data) ? b.data : b.data == null ? [] : [b.data]).map(obj).filter((x): x is Obj => !!x);
	if (!items.length) return [ignore("no data")];
	switch (event) {
		case "messages.upsert":
			return items.map((i) => incoming(i, now));
		case "messages.update":
			return items.map(receipt);
		case "connection.update":
			return items.map(connection);
		case "qrcode.updated":
			return items.map(qr);
		default:
			return [ignore(`event ${event || "(none)"}`)];
	}
}
