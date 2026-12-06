// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { checkNumber } from "@/lib/whatsapp/send";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** { messageId, to }: a number typed in the send dialog, read with the lead's country and looked up on WhatsApp. */
export async function POST(req: NextRequest) {
	return asOwner(req, async () => {
		const b = (await req.json().catch(() => ({}))) as { messageId?: unknown; to?: unknown };
		return NextResponse.json(await checkNumber(Number(b.messageId), String(b.to ?? "").slice(0, 60)));
	});
}
