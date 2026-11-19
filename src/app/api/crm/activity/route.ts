// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { nicheIds } from "@/lib/crm";
import { listActivity } from "@/lib/crmLog";
import { currentNiche } from "@/lib/crmScope";

export const dynamic = "force-dynamic";

/** ?before=<id>&actor=&module=&q= — newest first, 100 at a time. */
export async function GET(req: NextRequest) {
	const sp = req.nextUrl.searchParams;
	const niche = await currentNiche();
	return NextResponse.json(
		listActivity({ before: Number(sp.get("before")) || undefined, actor: sp.get("actor") || undefined, module: sp.get("module") || undefined, q: sp.get("q") || undefined, limit: 100, ids: niche ? nicheIds(niche) : undefined }),
	);
}
