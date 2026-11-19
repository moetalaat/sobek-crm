// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { MetadataRoute } from "next";
import { BRAND } from "@/brand";

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: BRAND.name,
		short_name: BRAND.name,
		description: "Agentic CRM",
		start_url: "/crm",
		display: "standalone",
		background_color: "#fafafa",
		theme_color: "#ffffff",
		icons: [
			{ src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
			{ src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
			{ src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
		],
	};
}
