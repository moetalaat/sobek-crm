// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { getRecord } from "@/lib/crm";
import { addFile } from "@/lib/crmFiles";
import { getAnalysis } from "@/lib/intel/analyze";
import { buildReport } from "@/lib/intel/report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

function html(id: number) {
	const a = getAnalysis(id);
	if (!a?.self) return null;
	return { a, page: buildReport(a, { brand: process.env.REPORT_BRAND || null }) };
}

/** The report as a page. */
export async function GET(_req: NextRequest, { params }: Ctx) {
	const r = html(Number((await params).id));
	if (!r) return new NextResponse("No analysis yet", { status: 404 });
	return new NextResponse(r.page, { headers: { "content-type": "text/html; charset=utf-8" } });
}

/** Saves a copy into the record's Offering. */
export async function POST(_req: NextRequest, { params }: Ctx) {
	const id = Number((await params).id);
	const r = html(id);
	const rec = getRecord(id);
	if (!r || !rec) return NextResponse.json({ errors: ["No analysis yet"] }, { status: 404 });
	const slug = rec.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
	const f = addFile(id, `${slug}-search-report-${new Date().toISOString().slice(0, 10)}.html`, "text/html", Buffer.from(r.page, "utf8"));
	return NextResponse.json({ file: f });
}
