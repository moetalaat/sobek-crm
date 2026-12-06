// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// node --test src/lib/whatsapp/events.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEvent } from "./events.ts";

const NOW = Date.parse("2026-12-03T10:00:00Z");
const opts = { instance: "crm", now: NOW };
const env = (event, data, instance = "crm") => ({ event, instance, data, date_time: "2026-12-03T10:00:00.000Z", sender: "201000000001@s.whatsapp.net", apikey: "x" });
const one = (body) => {
	const out = parseEvent(body, opts);
	assert.equal(out.length, 1, JSON.stringify(out));
	return out[0];
};
const incoming = (key, message, extra = {}) =>
	env("messages.upsert", { key: { id: "IN1", fromMe: false, ...key }, pushName: "Ahmed", message, messageTimestamp: 1764756000, ...extra });
const PHONE = "201001234567@s.whatsapp.net";

test("connection: state, the linked number and name, and the reason it closed", () => {
	assert.deepEqual(one(env("connection.update", { instance: "crm", wuid: "201000000001:12@s.whatsapp.net", profileName: "Acme", state: "open", statusReason: 200 })), {
		type: "connection",
		state: "open",
		number: "201000000001",
		name: "Acme",
		reason: 200,
	});
	assert.deepEqual(one(env("CONNECTION_UPDATE", { instance: "crm", state: "close", statusReason: 401 })), {
		type: "connection",
		state: "close",
		number: null,
		name: null,
		reason: 401,
	});
});

test("a new QR code", () => {
	assert.deepEqual(one(env("qrcode.updated", { qrcode: { instance: "crm", pairingCode: null, code: "2@abc", base64: "data:image/png;base64,AAA" } })), {
		type: "qr",
		base64: "data:image/png;base64,AAA",
		code: "2@abc",
		pairingCode: null,
	});
});

test("receipts on our own messages, matched by the WhatsApp message id", () => {
	const r = (status, fromMe = true) => parseEvent(env("messages.update", { keyId: "OUT1", remoteJid: "12345@lid", fromMe, status }), opts)[0];
	assert.deepEqual(r("SERVER_ACK"), { type: "receipt", waId: "OUT1", status: "sent" });
	assert.deepEqual(r("DELIVERY_ACK"), { type: "receipt", waId: "OUT1", status: "delivered" });
	assert.deepEqual(r("READ"), { type: "receipt", waId: "OUT1", status: "read" });
	assert.deepEqual(r("PLAYED"), { type: "receipt", waId: "OUT1", status: "read" });
	assert.deepEqual(r("ERROR"), { type: "receipt", waId: "OUT1", status: "error" });
	assert.deepEqual(r(4), { type: "receipt", waId: "OUT1", status: "read" });
	assert.equal(r("READ", false).type, "ignore");
	assert.equal(r("DELETED").type, "ignore");
});

test("an incoming text reply", () => {
	assert.deepEqual(one(incoming({ remoteJid: PHONE }, { conversation: "Hi, how much?" })), {
		type: "incoming",
		waId: "IN1",
		jid: PHONE,
		lid: null,
		phone: "201001234567",
		name: "Ahmed",
		text: "Hi, how much?",
		at: 1764756000 * 1000,
	});
	assert.equal(one(incoming({ remoteJid: PHONE }, { extendedTextMessage: { text: "With a link https://x.y" } })).text, "With a link https://x.y");
	assert.equal(one(incoming({ remoteJid: PHONE }, { ephemeralMessage: { message: { conversation: "Disappearing" } } })).text, "Disappearing");
});

test("media and other replies get a placeholder", () => {
	const text = (message) => one(incoming({ remoteJid: PHONE }, message)).text;
	assert.equal(text({ imageMessage: { caption: "Our menu", mimetype: "image/jpeg" } }), "[image] Our menu");
	assert.equal(text({ imageMessage: { mimetype: "image/jpeg" } }), "[image]");
	assert.equal(text({ videoMessage: { caption: "" } }), "[video]");
	assert.equal(text({ audioMessage: { ptt: true } }), "[voice note]");
	assert.equal(text({ audioMessage: { ptt: false } }), "[audio]");
	assert.equal(text({ documentMessage: { fileName: "menu.pdf" } }), "[document: menu.pdf]");
	assert.equal(text({ documentWithCaptionMessage: { message: { documentMessage: { fileName: "a.pdf", caption: "see" } } } }), "[document: a.pdf] see");
	assert.equal(text({ stickerMessage: {} }), "[sticker]");
	assert.equal(text({ locationMessage: {} }), "[location]");
	assert.equal(text({ contactMessage: { displayName: "Sara" } }), "[contact: Sara]");
	assert.equal(text({ reactionMessage: { text: "👍", key: { id: "OUT1" } } }), "[reaction 👍]");
	assert.equal(text({ somethingNew: {} }), "[message]");
});

test("a chat addressed by LID uses the phone JID when Evolution knows it", () => {
	const withAlt = one(incoming({ remoteJid: "98765@lid", remoteJidAlt: PHONE }, { conversation: "hi" }));
	assert.equal(withAlt.jid, PHONE);
	assert.equal(withAlt.lid, "98765@lid");
	assert.equal(withAlt.phone, "201001234567");
	const bare = one(incoming({ remoteJid: "98765@lid" }, { conversation: "hi" }));
	assert.equal(bare.jid, "98765@lid");
	assert.equal(bare.lid, "98765@lid");
	assert.equal(bare.phone, null);
});

test("groups, status updates, our own messages and protocol noise are ignored", () => {
	const kind = (body) => parseEvent(body, opts)[0]?.type;
	assert.equal(kind(incoming({ remoteJid: "1203@g.us", participant: PHONE }, { conversation: "group" })), "ignore");
	assert.equal(kind(incoming({ remoteJid: "status@broadcast", participant: PHONE }, { conversation: "story" })), "ignore");
	assert.equal(kind(incoming({ remoteJid: "120@newsletter" }, { conversation: "channel" })), "ignore");
	assert.equal(kind(incoming({ remoteJid: PHONE, fromMe: true }, { conversation: "sent from the phone" })), "ignore");
	assert.equal(kind(incoming({ remoteJid: PHONE }, { protocolMessage: { type: 0 } })), "ignore");
	assert.equal(kind(incoming({ remoteJid: PHONE }, { senderKeyDistributionMessage: {}, messageContextInfo: {} })), "ignore");
	assert.equal(kind(incoming({ remoteJid: PHONE }, { reactionMessage: { text: "" } })), "ignore");
});

test("other instances, other events and junk are ignored", () => {
	assert.equal(parseEvent(env("messages.upsert", { key: { remoteJid: PHONE, id: "x" }, message: { conversation: "hi" } }, "other"), opts)[0].type, "ignore");
	assert.equal(parseEvent(env("chats.update", {}), opts)[0].type, "ignore");
	assert.deepEqual(parseEvent(null, opts), []);
	assert.deepEqual(parseEvent("nope", opts), []);
	assert.equal(parseEvent({ event: "messages.upsert", instance: "crm" }, opts)[0].type, "ignore");
});

test("a list of messages in one event, and timestamps in other shapes", () => {
	const out = parseEvent(
		env("messages.upsert", [
			{ key: { id: "A", fromMe: false, remoteJid: PHONE }, message: { conversation: "one" }, messageTimestamp: { low: 1764756000, high: 0, unsigned: true } },
			{ key: { id: "B", fromMe: false, remoteJid: PHONE }, message: { conversation: "two" }, messageTimestamp: "1764756060" },
			{ key: { id: "C", fromMe: false, remoteJid: PHONE }, message: { conversation: "three" } },
		]),
		opts,
	);
	assert.deepEqual(
		out.map((e) => [e.waId, e.text, e.at]),
		[
			["A", "one", 1764756000000],
			["B", "two", 1764756060000],
			["C", "three", NOW],
		],
	);
});
