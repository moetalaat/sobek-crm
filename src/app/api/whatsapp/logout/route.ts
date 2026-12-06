// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { logout } from "@/lib/whatsapp/client";
import { markOwnerLogout, overview } from "@/lib/whatsapp/status";
import { clearQr, saveLink } from "@/lib/whatsapp/store";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Unlinks the WhatsApp number, or stops a link in progress. */
export async function POST(req: NextRequest) {
	return asOwner(req, async () => {
		markOwnerLogout();
		await logout();
		clearQr();
		saveLink({ state: "close", number: null, name: null, reason: null });
		return NextResponse.json(await overview());
	});
}
