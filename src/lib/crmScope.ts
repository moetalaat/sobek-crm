// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { cookies } from "next/headers";
import { niches } from "./crm";

/** The niche chosen in the CRM sidebar (a cookie, so every page renders scoped). Null means all niches. */
export async function currentNiche(): Promise<string | null> {
	const raw = (await cookies()).get("crm_niche")?.value;
	if (!raw) return null;
	const want = decodeURIComponent(raw).trim().toLowerCase();
	return niches().find((n) => n.toLowerCase() === want) ?? null;
}
