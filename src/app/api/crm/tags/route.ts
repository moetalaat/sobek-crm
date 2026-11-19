// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse } from "next/server";
import { listRecords } from "@/lib/crm";
import { LEAD_TAGS, splitTags } from "@/lib/crmTypes";

export const dynamic = "force-dynamic";

/** The suggested weak points plus every tag already in use. */
export async function GET() {
	const seen = new Map(LEAD_TAGS.map((t) => [t.toLowerCase(), t]));
	for (const r of listRecords("leads")) for (const t of splitTags(r.data.tags)) if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
	return NextResponse.json({ tags: [...seen.values()].sort((a, b) => a.localeCompare(b)) });
}
