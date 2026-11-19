// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { convertLead } from "@/lib/crm";

export const dynamic = "force-dynamic";

/** { deal?: { name, amount, stage, closingDate } } */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const id = Number((await params).id);
	const b = (await req.json().catch(() => ({}))) as { deal?: { name?: string; amount?: number | null; stage?: string; closingDate?: string | null } | null };
	const r = convertLead(id, b.deal ?? null);
	if (r.errors.length) return NextResponse.json(r, { status: 400 });
	return NextResponse.json(r);
}
