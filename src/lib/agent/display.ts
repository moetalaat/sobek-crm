// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// What a chat looks like on screen: user texts, and per assistant reply its text and the tools it used, in order.
// Pure, so the server builds it from stored messages and the client builds the live reply the same way.

export type Part = { kind: "text"; text: string } | { kind: "tool"; name: string; detail?: string };
export type Item = { role: "user"; text: string } | { role: "assistant"; parts: Part[] };

export const TOOL_LABELS: Record<string, string> = {
	crm_guide: "Read the guide",
	crm_find: "Searched the CRM",
	crm_get: "Opened a record",
	crm_save: "Saved to the CRM",
	crm_convert: "Converted a lead",
	crm_delete: "Deleted a record",
	crm_activity: "Read the activity feed",
	intel_search: "Searched Google Maps",
	intel_analyze: "Compared with rivals",
	intel_people: "Looked for decision makers",
	web_search: "Searched the web",
	web_fetch: "Read a page",
};

function detailOf(name: string, input: unknown): string | undefined {
	const i = (input ?? {}) as Record<string, unknown>;
	const v = i.query ?? i.url ?? (i.id !== undefined ? `#${i.id}` : undefined) ?? (name === "crm_save" && i.module ? String(i.module) : undefined);
	return v === undefined || v === null || v === "" ? undefined : String(v).slice(0, 80);
}

/** The open page the chat sends along with a message isn't shown as part of it. */
const said = (t: string) => t.replace(/^<page>[^<]*<\/page>\n?/, "");

type OpenAIRaw = { role: string; content?: string | { type: string; text?: string }[] | null; tool_calls?: { function?: { name?: string; arguments?: string } }[] };

/** The same, for chats stored as OpenAI chat messages (every provider but Anthropic). */
export function toItemsOpenAI(messages: OpenAIRaw[]): Item[] {
	const out: Item[] = [];
	const textOf = (c: OpenAIRaw["content"]) => (typeof c === "string" ? c : (c ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n"));
	for (const m of messages) {
		if (m.role === "user") {
			const text = said(textOf(m.content));
			if (text) out.push({ role: "user", text });
			continue;
		}
		if (m.role !== "assistant") continue;
		let a = out[out.length - 1];
		if (!a || a.role !== "assistant") out.push((a = { role: "assistant", parts: [] }));
		const text = textOf(m.content);
		if (text) {
			const last = a.parts[a.parts.length - 1];
			if (last?.kind === "text") last.text += `\n\n${text}`;
			else a.parts.push({ kind: "text", text });
		}
		for (const c of m.tool_calls ?? []) {
			const name = c.function?.name;
			if (!name) continue;
			let input: unknown;
			try {
				input = JSON.parse(c.function?.arguments || "{}");
			} catch {
				input = undefined;
			}
			a.parts.push({ kind: "tool", name, detail: detailOf(name, input) });
		}
	}
	return out;
}

type RawBlock = { type: string; text?: string; name?: string; input?: unknown };
type Raw = { role: "user" | "assistant"; content: string | RawBlock[] };

export function toItems(messages: Raw[]): Item[] {
	const out: Item[] = [];
	for (const m of messages) {
		if (m.role === "user") {
			const text = said(typeof m.content === "string" ? m.content : m.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n"));
			if (text) out.push({ role: "user", text });
			continue;
		}
		let a = out[out.length - 1];
		if (!a || a.role !== "assistant") out.push((a = { role: "assistant", parts: [] }));
		for (const b of typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content) {
			if (b.type === "text" && b.text) {
				const last = a.parts[a.parts.length - 1];
				if (last?.kind === "text") last.text += b.text;
				else a.parts.push({ kind: "text", text: b.text });
			} else if ((b.type === "tool_use" || b.type === "server_tool_use") && b.name) a.parts.push({ kind: "tool", name: b.name, detail: detailOf(b.name, b.input) });
		}
	}
	return out;
}
