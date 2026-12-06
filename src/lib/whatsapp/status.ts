// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { toWhatsApp } from "../phone";
import { dailyLimit, linkStatus, waConfigured, waMissing, type Conn, type Qr } from "./client";
import { libraryFiles, type LibraryFile } from "./library";
import { currentQr, savedLink, sentToday } from "./store";

// The WhatsApp card in Settings, and the one line the agent gets in crm_guide.

/** Why WhatsApp closed the link, by its code; other codes are passing drops it reconnects from. */
const REASONS: Record<number, string> = {
	401: "WhatsApp logged this number out: it was unlinked on the phone, or banned.",
	403: "WhatsApp refused this number: it may be banned.",
	440: "Another link replaced this one.",
	500: "The WhatsApp session broke: link the number again.",
};

export type WaOverview = {
	configured: boolean;
	/** the .env settings still missing */
	missing: string[];
	state: Conn | "unreachable";
	/** why Evolution API can't be reached */
	error: string | null;
	number: string | null;
	name: string | null;
	/** why WhatsApp closed the link, when it did */
	problem: string | null;
	qr: Qr | null;
	sentToday: number;
	limit: number;
	library: LibraryFile[];
};

/** +digits as an international number to read ("+20 10 12345678"). */
export function showNumber(digits: string | null | undefined): string | null {
	if (!digits) return null;
	const n = toWhatsApp(`+${digits}`);
	return "error" in n ? `+${digits}` : n.display;
}

const ownerLogout = globalThis as unknown as { __waOwnerLogout?: number };
/** The owner unlinked from the CRM: WhatsApp's "logged out" that follows is theirs, not a ban. */
export const markOwnerLogout = () => {
	ownerLogout.__waOwnerLogout = Date.now();
};
export const ownerLoggedOutLately = () => Date.now() - (ownerLogout.__waOwnerLogout ?? 0) < 60_000;

export async function overview(): Promise<WaOverview> {
	const base = { missing: waMissing(), sentToday: sentToday(), limit: dailyLimit(), library: libraryFiles() };
	const saved = savedLink();
	if (!waConfigured()) return { ...base, configured: false, state: "close", error: null, number: null, name: null, problem: null, qr: null };
	try {
		const l = await linkStatus();
		const qr = l.state === "connecting" ? currentQr() : null;
		const problem = l.state === "close" && saved?.state === "close" && saved.reason ? (REASONS[saved.reason] ?? null) : null;
		return {
			...base,
			configured: true,
			state: l.state,
			error: null,
			number: showNumber(l.number ?? (problem ? saved?.number : null)),
			name: l.name,
			problem,
			qr: qr ? { base64: qr.base64, code: qr.code, pairingCode: qr.pairingCode } : null,
		};
	} catch (e) {
		return { ...base, configured: true, state: "unreachable", error: e instanceof Error ? e.message : String(e), number: showNumber(saved?.number), name: saved?.name ?? null, problem: null, qr: null };
	}
}

/** For the agent: whether the owner can send WhatsApp drafts from the CRM. From what the webhook last said (no call). */
export function waGuideLine(): string {
	if (!waConfigured()) return "WhatsApp: not set up in this CRM. WhatsApp drafts are sent by the owner by hand.";
	const s = savedLink();
	if (s?.state === "open")
		return `WhatsApp: linked as ${showNumber(s.number) ?? "a number"}. The owner sends WhatsApp drafts from the message page, with files if picked (${sentToday()} of ${dailyLimit()} today).`;
	return "WhatsApp: not linked right now (the owner links it in Settings, Connect). Draft WhatsApp messages as usual.";
}
