// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { getRecord } from "@/lib/crm";
import { getMarket, startMarket } from "@/lib/intel/market";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
	return NextResponse.json(getMarket(Number((await params).id)));
}

/** { niche, area?, force? } starts or refreshes the market report data. */
export async function POST(req: NextRequest, { params }: Ctx) {
	const id = Number((await params).id);
	if (!getRecord(id)) return NextResponse.json({ errors: ["No such record"] }, { status: 404 });
	const b = (await req.json().catch(() => ({}))) as { niche?: string; area?: string; force?: boolean };
	if (!b.niche?.trim()) return NextResponse.json({ errors: ["Add the niche"] }, { status: 400 });
	return NextResponse.json(startMarket(id, { niche: b.niche, area: b.area, force: b.force }));
}
