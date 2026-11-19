// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { detail, getRecord } from "@/lib/crm";
import { addFile, addLink, MAX_FILE } from "@/lib/crmFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Multipart with one or more "file" parts uploads files; JSON { url, name? } adds a link. Returns the record detail. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const id = Number((await params).id);
	if (!getRecord(id)) return NextResponse.json({ errors: ["No such record"] }, { status: 404 });
	if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
		const form = await req.formData();
		const errors: string[] = [];
		for (const f of form.getAll("file")) {
			if (!(f instanceof File)) continue;
			if (f.size > MAX_FILE) errors.push(`${f.name} is over 25 MB`);
			else addFile(id, f.name, f.type, Buffer.from(await f.arrayBuffer()));
		}
		if (errors.length) return NextResponse.json({ errors }, { status: 400 });
	} else {
		const b = (await req.json().catch(() => ({}))) as { url?: string; name?: string };
		if (!addLink(id, String(b.url ?? ""), b.name)) return NextResponse.json({ errors: ["Add a link"] }, { status: 400 });
	}
	return NextResponse.json(detail(id));
}
