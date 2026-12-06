// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { detail } from "@/lib/crm";
import { sendMessage, type FileChoice } from "@/lib/whatsapp/send";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/** { messageId, to, files: [{ from: "record" | "library", id }], repeatOk? }: sends the message on WhatsApp.
 *  Returns what went, what didn't (a file after the text) and the message's detail. */
export async function POST(req: NextRequest) {
	return asOwner(req, async () => {
		const b = (await req.json().catch(() => ({}))) as { messageId?: unknown; to?: unknown; files?: unknown; repeatOk?: unknown };
		const id = Number(b.messageId);
		const r = await sendMessage(id, { to: typeof b.to === "string" ? b.to.slice(0, 60) : null, files: Array.isArray(b.files) ? (b.files as FileChoice[]) : [], repeatOk: b.repeatOk === true });
		return NextResponse.json({ ...r, detail: detail(id) });
	});
}
