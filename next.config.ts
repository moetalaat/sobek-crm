// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { NextConfig } from "next";

// Sent with every response: no framing (clickjacking), no MIME sniffing, no full URLs leaked to other sites, and no
// camera, microphone or location access.
const SECURITY_HEADERS = [
	{ key: "X-Frame-Options", value: "DENY" },
	{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
	{ key: "X-Content-Type-Options", value: "nosniff" },
	{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
	{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
	serverExternalPackages: ["playwright-core", "undici"],
	images: { unoptimized: true },
	poweredByHeader: false,
	// `next dev` only. It drops a compiled route after 60 s idle and compiles it again on the next request (2 to 17 s,
	// slower the longer the server has run), which times out the screen checker's flows. Keep them for the session.
	onDemandEntries: { maxInactiveAge: 8 * 60 * 60 * 1000 },
	async headers() {
		return [{ source: "/:path*", headers: SECURITY_HEADERS }];
	},
};

export default nextConfig;
