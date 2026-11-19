// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { importPlaces } from "@/lib/intel/searches";

export const dynamic = "force-dynamic";

/** { key, indexes, niche? } -> new lead ids */
export async function POST(req: NextRequest) {
	const b = (await req.json().catch(() => ({}))) as { key?: string; indexes?: number[]; niche?: string };
	if (!b.key || !Array.isArray(b.indexes)) return NextResponse.json({ errors: ["Pick businesses to add"] }, { status: 400 });
	return NextResponse.json({ ids: importPlaces(b.key, b.indexes.map(Number), b.niche) });
}
