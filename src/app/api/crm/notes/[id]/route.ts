// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { deleteNote, updateNote } from "@/lib/crm";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
	const b = (await req.json().catch(() => ({}))) as { body?: string; source?: string | null };
	updateNote(Number((await params).id), String(b.body ?? ""), b.source);
	return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
	deleteNote(Number((await params).id));
	return new NextResponse(null, { status: 204 });
}
