// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, safeEqual, sessionToken } from "@/lib/auth";
import { clientIp, failed, lockedFor, succeeded } from "@/lib/backoff";

// Plain form POST. Relative Location because behind `next start -H 0.0.0.0` the request origin is 0.0.0.0.
export async function POST(req: NextRequest) {
	const expected = process.env.APP_PASSWORD;
	if (!expected) return new NextResponse("APP_PASSWORD is not set on the server.", { status: 500 });
	const form = await req.formData().catch(() => null);
	const submitted = String(form?.get("password") ?? "");
	const [mine, theirs] = await Promise.all([sessionToken(expected), sessionToken(submitted)]);
	const to = (p: string) => new NextResponse(null, { status: 303, headers: { location: p } });
	const ip = clientIp(req.headers);
	const wait = lockedFor(ip);
	if (wait) return to(`/login?error=1&wait=${wait}`);
	if (!submitted || !safeEqual(mine, theirs)) {
		failed(ip);
		await new Promise((r) => setTimeout(r, 600));
		return to("/login?error=1");
	}
	succeeded(ip);
	const res = to("/");
	const https = req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
	res.cookies.set(SESSION_COOKIE, mine, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: SESSION_MAX_AGE });
	return res;
}
