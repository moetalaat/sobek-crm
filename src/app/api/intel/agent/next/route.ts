// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse } from "next/server";
import { claimJob, workerPing } from "@/lib/intel/store";
import { workerAllowed } from "../auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
	if (!workerAllowed(req)) return new NextResponse("Not found", { status: 404 });
	workerPing();
	const job = claimJob(["maps", "serp", "place"]);
	return job ? NextResponse.json(job) : new NextResponse(null, { status: 204 });
}
