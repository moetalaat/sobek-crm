// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { deleteFile, readBlob, renameFile } from "@/lib/crmFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Serves an uploaded file; ?download forces a download, otherwise PDFs and images open in the browser. */
export async function GET(req: NextRequest, { params }: Ctx) {
	const b = readBlob(Number((await params).id));
	if (!b) return new NextResponse("Not found", { status: 404 });
	const inline = !req.nextUrl.searchParams.has("download") && /^(image\/|application\/pdf|text\/plain|text\/html)/.test(b.file.mime ?? "");
	return new NextResponse(new Uint8Array(b.bytes), {
		headers: {
			"content-type": b.file.mime ?? "application/octet-stream",
			"content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(b.file.name)}`,
			"cache-control": "private, max-age=3600",
			// An uploaded HTML file opens as an isolated document: no scripts, no access to the app.
			...(b.file.mime === "text/html" ? { "content-security-policy": "sandbox" } : {}),
		},
	});
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
	const b = (await req.json().catch(() => ({}))) as { name?: string };
	renameFile(Number((await params).id), String(b.name ?? ""));
	return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
	deleteFile(Number((await params).id));
	return new NextResponse(null, { status: 204 });
}
