// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse } from "next/server";
import { releaseJob, renewJob, workerPing } from "@/lib/intel/store";
import { workerAllowed } from "../auth";

export const dynamic = "force-dynamic";

// The worker's sign of life while it works: { id } keeps that job's lease, { id, release: true } hands it back.
export async function POST(req: Request) {
	if (!workerAllowed(req)) return new NextResponse("Not found", { status: 404 });
	workerPing();
	const b = (await req.json().catch(() => ({}))) as { id?: number; release?: boolean };
	const id = Number(b.id);
	if (Number.isInteger(id) && id > 0) (b.release ? releaseJob : renewJob)(id);
	return new NextResponse(null, { status: 204 });
}
