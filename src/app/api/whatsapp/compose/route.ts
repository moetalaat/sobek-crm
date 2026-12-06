// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { composeInfo } from "@/lib/whatsapp/send";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** ?messageId: what the send dialog needs (the number and its check, the last send to it, the files to pick from). */
export async function GET(req: NextRequest) {
	return asOwner(req, async () => NextResponse.json(await composeInfo(Number(req.nextUrl.searchParams.get("messageId")))));
}
