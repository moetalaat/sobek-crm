// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { toWhatsApp } from "@/lib/phone";
import { connect } from "@/lib/whatsapp/client";
import { markOwnerLogout, overview } from "@/lib/whatsapp/status";
import { clearQr, setQr } from "@/lib/whatsapp/store";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** { number? }: starts linking a WhatsApp number from the beginning (a link in progress ends). With the phone's own
 *  number, WhatsApp gives a pairing code to type instead of a QR code. */
export async function POST(req: NextRequest) {
	return asOwner(req, async () => {
		const b = (await req.json().catch(() => ({}))) as { number?: unknown };
		let digits: string | null = null;
		if (typeof b.number === "string" && b.number.trim()) {
			if (!/^\s*(\+|00)/.test(b.number)) return NextResponse.json({ errors: ["Write the phone's number with + and the country code"] }, { status: 400 });
			const n = toWhatsApp(b.number);
			if ("error" in n) return NextResponse.json({ errors: [n.error] }, { status: 400 });
			digits = n.digits;
		}
		// The link in progress ends: its "logged out" is the owner's doing, not a ban, and its last code is gone.
		markOwnerLogout();
		clearQr();
		const r = await connect(digits);
		if (r.qr) setQr(r.qr);
		return NextResponse.json(await overview());
	});
}
