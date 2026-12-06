// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { ownerOnly } from "@/lib/ownerOnly";
import { WaError } from "@/lib/whatsapp/client";
import { Refused } from "@/lib/whatsapp/send";

/** Runs a WhatsApp route for the owner only, and turns refusals into the { errors } answers the screens show. */
export async function asOwner(req: NextRequest, fn: () => Promise<Response> | Response): Promise<Response> {
	const denied = await ownerOnly(req);
	if (denied) return denied;
	try {
		return await fn();
	} catch (e) {
		if (e instanceof Refused) return NextResponse.json({ errors: [e.message], ...(e.extra ?? {}) }, { status: e.status });
		if (e instanceof WaError) return NextResponse.json({ errors: [e.message] }, { status: e.status });
		console.error("[whatsapp]", e instanceof Error ? e.message : e);
		return NextResponse.json({ errors: ["Something went wrong with WhatsApp"] }, { status: 500 });
	}
}
