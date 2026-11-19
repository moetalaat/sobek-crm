// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { getMarket } from "@/lib/intel/market";
import { buildMarketReport } from "@/lib/intel/report2";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const m = getMarket(Number((await params).id));
	if (!m) return new NextResponse("No market report yet", { status: 404 });
	return new NextResponse(buildMarketReport(m), { headers: { "content-type": "text/html; charset=utf-8" } });
}
