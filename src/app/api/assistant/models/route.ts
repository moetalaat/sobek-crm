// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { PROVIDERS, type ProviderId } from "@/lib/agent/providers";
import { providerModels } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** GET ?provider=openai: the model ids that provider's key can use (empty without a key or when its list fails). */
export async function GET(req: Request) {
	const id = new URL(req.url).searchParams.get("provider") ?? "";
	if (!PROVIDERS.some((p) => p.id === id)) return Response.json({ errors: ["Unknown provider"] }, { status: 400 });
	return Response.json({ models: await providerModels(id as ProviderId) });
}
