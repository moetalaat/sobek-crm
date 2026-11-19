// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { preflight, CORS } from "@/lib/cors";
import { revokeToken } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
	const form = await req.formData().catch(() => null);
	const t = String(form?.get("token") ?? "");
	if (t) revokeToken(t);
	return new Response(null, { status: 200, headers: CORS });
}

export const OPTIONS = preflight;
