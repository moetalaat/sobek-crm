// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { MAX_FILE } from "@/lib/crmFiles";
import { addLibraryFile, libraryFiles } from "@/lib/whatsapp/library";
import { asOwner } from "../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
	return asOwner(req, () => NextResponse.json({ library: libraryFiles() }));
}

/** Multipart with one or more "file" parts: adds them to the library. Returns the library and the new files' ids. */
export async function POST(req: NextRequest) {
	return asOwner(req, async () => {
		if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) return NextResponse.json({ errors: ["Upload a file"] }, { status: 400 });
		const form = await req.formData();
		const errors: string[] = [];
		const added: number[] = [];
		for (const f of form.getAll("file")) {
			if (!(f instanceof File)) continue;
			if (f.size > MAX_FILE) errors.push(`${f.name} is over 25 MB`);
			else {
				const x = addLibraryFile(f.name, f.type, Buffer.from(await f.arrayBuffer()));
				if (x) added.push(x.id);
			}
		}
		if (errors.length) return NextResponse.json({ errors, library: libraryFiles(), added }, { status: 400 });
		if (!added.length) return NextResponse.json({ errors: ["Upload a file"] }, { status: 400 });
		return NextResponse.json({ library: libraryFiles(), added });
	});
}
