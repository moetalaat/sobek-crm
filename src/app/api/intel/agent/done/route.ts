// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse } from "next/server";
import { finishJob } from "@/lib/intel/store";
import { workerAllowed } from "../auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
	if (!workerAllowed(req)) return new NextResponse("Not found", { status: 404 });
	const b = (await req.json().catch(() => ({}))) as { id?: number; result?: unknown; error?: string };
	const j = finishJob(Number(b.id), b.result ?? null, b.error ?? null);
	return j ? NextResponse.json({ ok: true }) : new NextResponse("No such job", { status: 404 });
}
