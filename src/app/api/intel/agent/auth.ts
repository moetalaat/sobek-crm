// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { timingSafeEqual } from "node:crypto";

/** The browser worker authenticates with API_TOKEN in x-api-token (it has no session). */
export function workerAllowed(req: Request): boolean {
	const want = process.env.API_TOKEN;
	const got = req.headers.get("x-api-token") ?? "";
	if (!want || want.length < 32 || got.length !== want.length) return false;
	return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
