// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { addNote, detail } from "@/lib/crm";

export const dynamic = "force-dynamic";

/** { kind: "note" | "finding", body, source? } */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const id = Number((await params).id);
	const b = (await req.json().catch(() => ({}))) as { kind?: string; body?: string; source?: string };
	const n = addNote(id, b.kind === "finding" ? "finding" : "note", String(b.body ?? ""), b.source);
	if (!n) return NextResponse.json({ errors: ["Empty note or no such record"] }, { status: 400 });
	return NextResponse.json(detail(id));
}
