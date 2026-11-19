// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession, safeEqual, sessionToken } from "@/lib/auth";
import { clientIp, failed, lockedFor, succeeded } from "@/lib/backoff";
import { issueCode } from "@/lib/oauth";
import { AUTH_PARAMS, backTo, checkAuthRequest, readAuthParams } from "@/lib/oauthRequest";

export const dynamic = "force-dynamic";

const go = (to: string) => new NextResponse(null, { status: 303, headers: { location: to } });

export async function POST(req: Request) {
	const form = await req.formData().catch(() => null);
	const get = (k: string) => {
		const v = form?.get(k);
		return typeof v === "string" ? v : null;
	};
	const p = readAuthParams(get);
	const r = checkAuthRequest(p);
	const again = (extra: Record<string, string>) => {
		const q = new URLSearchParams();
		for (const k of AUTH_PARAMS) if (p[k]) q.set(k, p[k]!);
		for (const [k, v] of Object.entries(extra)) q.set(k, v);
		return go(`/oauth/authorize?${q}`);
	};
	if ("error" in r) return again({});
	if (r.problem) return go(backTo(r.redirectUri, { error: r.problem, state: p.state }));
	if (get("decision") !== "allow") return go(backTo(r.redirectUri, { error: "access_denied", state: p.state }));

	const cookie = req.headers.get("cookie")?.split(";").map((s) => s.trim()).find((s) => s.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
	if (!(await isValidSession(cookie))) {
		const ip = clientIp(req.headers);
		const wait = lockedFor(ip);
		if (wait) return again({ error: "1", wait: String(wait) });
		const want = process.env.APP_PASSWORD;
		const pw = get("password") ?? "";
		if (!want || !pw || !safeEqual(await sessionToken(want), await sessionToken(pw))) {
			failed(ip);
			await new Promise((res) => setTimeout(res, 600));
			return again({ error: "1" });
		}
		succeeded(ip);
	}
	const code = issueCode({ clientId: r.client.client_id, redirectUri: r.redirectUri, challenge: p.code_challenge!, scope: p.scope ?? "mcp", resource: p.resource ?? null });
	return go(backTo(r.redirectUri, { code, state: p.state }));
}
