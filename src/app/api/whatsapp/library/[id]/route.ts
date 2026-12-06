// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { deleteLibraryFile, readLibraryBlob } from "@/lib/whatsapp/library";
import { asOwner } from "../../http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };
const INLINE = /^(image\/(jpeg|png|gif|webp)|application\/pdf|video\/mp4)$/;

/** Serves a library file: photos, PDFs and MP4s open in the browser (unless ?download), anything else downloads. */
export async function GET(req: NextRequest, { params }: Ctx) {
	const id = Number((await params).id);
	return asOwner(req, () => {
		const b = readLibraryBlob(id);
		if (!b) return new NextResponse("Not found", { status: 404 });
		const mime = b.file.mime ?? "application/octet-stream";
		const inline = !req.nextUrl.searchParams.has("download") && INLINE.test(mime);
		return new NextResponse(new Uint8Array(b.bytes), {
			headers: {
				"content-type": inline ? mime : "application/octet-stream",
				"content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(b.file.name)}`,
				"cache-control": "private, max-age=3600",
				"x-content-type-options": "nosniff",
			},
		});
	});
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
	const id = Number((await params).id);
	return asOwner(req, () => (deleteLibraryFile(id) ? new NextResponse(null, { status: 204 }) : NextResponse.json({ errors: ["No such file"] }, { status: 404 })));
}
