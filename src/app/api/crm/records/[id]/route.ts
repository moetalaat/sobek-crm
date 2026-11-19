// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { deleteRecords, detail, updateRecord } from "@/lib/crm";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
	const d = detail(Number((await params).id));
	return d ? NextResponse.json(d) : new NextResponse("Not found", { status: 404 });
}

/** { data } updates the given fields; returns the full detail. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
	const id = Number((await params).id);
	const body = (await req.json().catch(() => ({}))) as { data?: Record<string, unknown> };
	const r = updateRecord(id, body.data ?? {});
	if (r.errors.length) return NextResponse.json({ errors: r.errors }, { status: 400 });
	return NextResponse.json(detail(id));
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
	deleteRecords([Number((await params).id)]);
	return new NextResponse(null, { status: 204 });
}
