// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// White-label settings. Everything that names the product or the people using it comes from here, so a rebrand is
// a .env change. NEXT_PUBLIC_ values are inlined into the client at build time: rebuild after changing them.

export const BRAND = {
	/** Product name: browser tab, sign-in page, top bar. */
	name: process.env.NEXT_PUBLIC_BRAND_NAME || "Sobek",
	/** How the activity feed and timelines name changes made in the app's own screens. */
	owner: process.env.NEXT_PUBLIC_OWNER_NAME || "You",
	/** How they name changes made through the MCP endpoint (your assistant). */
	agent: process.env.NEXT_PUBLIC_AGENT_NAME || "Assistant",
	/** ISO 4217 code for deal amounts. */
	currency: process.env.NEXT_PUBLIC_CURRENCY || "USD",
};

/** "<page> · <brand>" for page titles. */
export const title = (page?: string) => (page ? `${page} · ${BRAND.name}` : BRAND.name);
