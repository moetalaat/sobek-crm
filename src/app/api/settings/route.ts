// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { GUIDE_KEYS, saveAssistant, saveGuide, type GuideKey } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** { guide: { key, text | null } } saves (null resets) a guide text.
 *  { assistant: { provider?, model?: { provider, id }, effort?, web? } } saves the assistant's settings. */
export async function POST(req: Request) {
	const b = (await req.json().catch(() => ({}))) as {
		guide?: { key?: string; text?: string | null };
		assistant?: { provider?: string; model?: { provider: string; id: string }; effort?: string; web?: boolean };
	};
	if (b.guide) {
		if (!GUIDE_KEYS.includes(b.guide.key as GuideKey)) return Response.json({ errors: ["Unknown guide"] }, { status: 400 });
		const t = b.guide.text;
		if (t !== null && (typeof t !== "string" || t.length > 100_000)) return Response.json({ errors: ["Text is missing or too long"] }, { status: 400 });
		saveGuide(b.guide.key as GuideKey, t);
	}
	if (b.assistant) {
		const a = b.assistant;
		if (a.model && (typeof a.model.id !== "string" || !a.model.id.trim())) return Response.json({ errors: ["Model is empty"] }, { status: 400 });
		saveAssistant(a);
	}
	return Response.json({ ok: true });
}
