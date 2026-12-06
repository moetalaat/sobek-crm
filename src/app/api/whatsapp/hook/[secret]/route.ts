// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { createHash, timingSafeEqual } from "node:crypto";
import { hookSecret, waConfigured, WA_INSTANCE } from "@/lib/whatsapp/client";
import { parseEvent } from "@/lib/whatsapp/events";
import { handleWaEvents } from "@/lib/whatsapp/hook";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Evolution API's webhook. Only Evolution API should reach it (keep it off the public internet), and only with the
 *  secret in the path; anything else is a 404 too, so the address gives nothing away. */
export async function POST(req: Request, { params }: { params: Promise<{ secret: string }> }) {
	const got = (await params).secret ?? "";
	if (!waConfigured() || !timingSafeEqual(digest(got), digest(hookSecret()))) return new Response("Not found", { status: 404 });
	const body = await req.json().catch(() => null);
	handleWaEvents(parseEvent(body, { instance: WA_INSTANCE }));
	return new Response(null, { status: 204 });
}
