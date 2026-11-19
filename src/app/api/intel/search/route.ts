// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { inCrm, listSearches, startSearch } from "@/lib/intel/searches";
import { queueSize } from "@/lib/intel/store";

export const dynamic = "force-dynamic";

export async function GET() {
	const searches = listSearches();
	return NextResponse.json({ searches: searches.map((s) => ({ ...s, inCrm: inCrm(s) })), queue: queueSize() });
}

/** { query, location, limit?, force? } */
export async function POST(req: NextRequest) {
	const b = (await req.json().catch(() => ({}))) as { query?: string; location?: string; limit?: number; force?: boolean };
	if (!b.query?.trim() || !b.location?.trim()) return NextResponse.json({ errors: ["Add what to search for and where"] }, { status: 400 });
	const s = startSearch(b.query, b.location, b.limit ?? 20, !!b.force);
	return NextResponse.json({ search: s ? { ...s, inCrm: inCrm(s) } : null });
}
