// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

const PUBLIC = ["/login", "/api/login", "/api/mcp/", "/api/intel/agent/", "/api/whatsapp/hook/", "/mcp", "/oauth/", "/.well-known/", "/media/images/2600x1200/bg-10.png", "/media/images/2600x1200/bg-10-dark.png"];

export async function middleware(req: NextRequest) {
	const { pathname } = req.nextUrl;
	// The MCP endpoints, the connector sign-in, the browser worker and the WhatsApp webhook check their own credentials.
	if (PUBLIC.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p))) return NextResponse.next();
	if (await isValidSession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
	// Scripts may call the API with the token as a bearer.
	const token = process.env.API_TOKEN;
	if (pathname.startsWith("/api/") && token && req.headers.get("authorization") === `Bearer ${token}`) return NextResponse.next();
	if (pathname.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
	// Middleware needs an absolute Location; build it from the Host the browser used (behind -H 0.0.0.0 the
	// request URL's own origin is 0.0.0.0, which the browser can't reach).
	const host = req.headers.get("host") ?? req.nextUrl.host;
	const proto = req.headers.get("x-forwarded-proto") === "https" ? "https" : "http";
	return NextResponse.redirect(`${proto}://${host}/login`, 307);
}

export const config = { matcher: ["/((?!_next/|favicon\\.ico|icon\\.svg|icon-\\d+\\.png|apple-icon\\.png|manifest\\.webmanifest|brands/).*)"] };
