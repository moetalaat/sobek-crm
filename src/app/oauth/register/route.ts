// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { json, preflight } from "@/lib/cors";
import { registerClient } from "@/lib/oauth";

// RFC 7591 dynamic client registration. Registering grants nothing: a token still needs the owner's password.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
	const meta = (await req.json().catch(() => null)) as Record<string, unknown> | null;
	if (!meta || typeof meta !== "object") return json({ error: "invalid_client_metadata", error_description: "Expected a JSON body" }, 400);
	const r = registerClient(meta);
	if ("error" in r) return json({ error: "invalid_redirect_uri", error_description: r.error }, 400);
	return json(r.client, 201);
}

export const OPTIONS = preflight;
