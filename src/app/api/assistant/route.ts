// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { errorText, runAssistant, type Emit } from "@/lib/agent/assistant";

// One assistant turn, streamed as server-sent events. Closing the request stops the run.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 800;

export async function POST(req: Request) {
	const body = (await req.json().catch(() => ({}))) as { chatId?: number | null; text?: string; page?: string };
	const text = String(body.text ?? "").trim();
	if (!text) return Response.json({ errors: ["Empty message"] }, { status: 400 });
	const enc = new TextEncoder();
	const stream = new ReadableStream<Uint8Array>({
		async start(ctrl) {
			let open = true;
			const emit: Emit = (e) => {
				if (!open) return;
				try {
					ctrl.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
				} catch {
					open = false;
				}
			};
			try {
				await runAssistant(body.chatId ? Number(body.chatId) : null, text, emit, req.signal, typeof body.page === "string" ? body.page : undefined);
			} catch (e) {
				emit({ type: "error", message: errorText(e) });
			}
			open = false;
			try {
				ctrl.close();
			} catch {}
		},
	});
	return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
