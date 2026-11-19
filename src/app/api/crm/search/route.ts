// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { search } from "@/lib/crm";
import { isModule, MODULE_KEYS } from "@/lib/crmTypes";

export const dynamic = "force-dynamic";

/** ?q=&modules=accounts,contacts */
export async function GET(req: NextRequest) {
	const sp = req.nextUrl.searchParams;
	const mods = (sp.get("modules") ?? "").split(",").filter(isModule);
	const hits = search(sp.get("q") ?? "", mods.length ? mods : [...MODULE_KEYS], 12);
	return NextResponse.json(hits.map((r) => ({ id: r.id, name: r.name, module: r.module, sub: String(r.data.company ?? r.data.title ?? r.data.email ?? "") })));
}
