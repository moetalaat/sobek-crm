// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { addNote, getRecord, updateRecord } from "../crm";
import { asActor, logChange } from "../crmLog";
import { toWhatsApp } from "../phone";
import type { WaEvent } from "./events";
import { ownerLoggedOutLately } from "./status";
import { clearQr, insertIn, matchOut, raiseStatus, savedLink, saveLink, setQr } from "./store";

// What happens when Evolution reports something. Changes are credited to "WhatsApp" in the timeline and the feed.
// A reply is kept only when it comes from a number the CRM messaged: it becomes a note on the lead, and the message
// and the lead become Replied. Anyone else's messages are dropped without a trace.

export const WA_ACTOR = "WhatsApp";
/** A lead in one of these moves to Replied when it answers; one further along (Qualified, Lost...) stays. */
const LEAD_TO_REPLIED = new Set(["New", "Pending offering", "Ready to pitch", "Contacted"]);

export function handleWaEvents(events: WaEvent[]) {
	for (const e of events) {
		try {
			handle(e);
		} catch (err) {
			console.error(`[whatsapp] ${e.type} event failed:`, err instanceof Error ? err.message : err);
		}
	}
}

function handle(e: WaEvent) {
	switch (e.type) {
		case "connection": {
			// Only "open" says which number; keep the last one known so a logout can say which number it was.
			const prev = savedLink();
			const reason = e.state !== "close" || (e.reason === 401 && ownerLoggedOutLately()) ? null : e.reason;
			saveLink({ state: e.state, number: e.number ?? prev?.number ?? null, name: e.name ?? prev?.name ?? null, reason });
			if (e.state !== "connecting") clearQr();
			return;
		}
		case "qr":
			setQr(e);
			return;
		case "receipt": {
			const row = raiseStatus(e.waId, e.status);
			const id = row?.message_id;
			if (row?.status === "error" && id && getRecord(id)) asActor(WA_ACTOR, () => logChange(id, `WhatsApp could not deliver ${row.kind === "text" ? "the text" : (row.file_name ?? row.kind)} to +${row.number}`));
			return;
		}
		case "incoming":
			return reply(e);
	}
}

function reply(e: Extract<WaEvent, { type: "incoming" }>) {
	const out = matchOut({ phone: e.phone, jid: e.jid, lid: e.lid });
	if (!out) return;
	if (!insertIn({ waId: e.waId, jid: e.jid, number: out.number, messageId: out.message_id, recordId: out.record_id, at: e.at })) return;
	const message = out.message_id ? getRecord(out.message_id) : null;
	const about = out.record_id ? getRecord(out.record_id) : null;
	const n = toWhatsApp(`+${out.number}`);
	const who = `${e.name ? `${e.name} ` : ""}(${"error" in n ? `+${out.number}` : n.display})`;
	asActor(WA_ACTOR, () => {
		const on = about ?? message;
		if (on) addNote(on.id, "note", `WhatsApp reply from ${who}:\n${e.text}`);
		if (message && (message.data.status === "Sent" || message.data.status === "No reply")) updateRecord(message.id, { status: "Replied" });
		if (about?.module === "leads" && LEAD_TO_REPLIED.has(String(about.data.status ?? ""))) updateRecord(about.id, { status: "Replied" });
	});
}
