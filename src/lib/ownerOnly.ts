// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "./auth";

const hostOf = (url: string | null | undefined) => {
	try {
		return url ? new URL(url).host : null;
	} catch {
		return null;
	}
};

/** For what is done in the owner's own name (WhatsApp): a signed-in browser on this site, nothing else. The bearer
 *  token (scripts) is not enough, and nor is a request that another site's page makes with the owner's cookie.
 *  Returns the refusal, or null to go ahead. */
export async function ownerOnly(req: NextRequest): Promise<NextResponse | null> {
	const deny = (why: string) => NextResponse.json({ errors: [why] }, { status: 403 });
	if (!(await isValidSession(req.cookies.get(SESSION_COOKIE)?.value))) return deny("Only the signed-in owner can do this, from the CRM's own pages");
	const site = req.headers.get("sec-fetch-site");
	if (site && site !== "same-origin" && site !== "none") return deny("Refused: the request came from another site");
	const origin = req.headers.get("origin");
	if (origin) {
		const from = hostOf(origin);
		const here = [req.headers.get("x-forwarded-host"), req.headers.get("host"), hostOf(process.env.PUBLIC_URL)].filter(Boolean);
		if (!from || !here.includes(from)) return deny("Refused: the request came from another site");
	}
	return null;
}
