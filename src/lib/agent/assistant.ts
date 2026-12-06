// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { z } from "zod";
import { BRAND } from "@/brand";
import { asActor } from "../crmLog";
import { db } from "../db";
import { assistantSettings, keyed, modelFor } from "../settings";
import { toItems, toItemsOpenAI, type Item } from "./display";
import { provider, type ProviderId } from "./providers";
import { agentTools, INSTRUCTIONS, type AgentTool } from "./tools";
import { proxiedFetch } from "@/lib/net";

// The built-in assistant: the same instructions and tools as the MCP endpoint, on whichever provider has a key in
// .env. A chat keeps the provider it started on. Messages are stored append-only in that provider's own format
// (Anthropic: full content blocks, thinking included; others: OpenAI chat messages), so every turn replays the
// conversation exactly as the model produced it.

type Param = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlock;
type OMsg = OpenAI.Chat.Completions.ChatCompletionMessageParam;
export type Chat = { id: number; title: string; provider: ProviderId; model: string; updatedAt: number };
type Row = { id: number; role: string; content: unknown };
export type Emit = (e: { type: "text"; text: string } | { type: "tool"; name: string } | { type: "error"; message: string } | { type: "chat"; chat: Chat } | { type: "done" }) => void;

const MAX_ROUNDS = 40;

const note = (web: "full" | "fetch" | "none") =>
	[
		`You are the assistant built into ${BRAND.name}, talking with ${BRAND.owner} in the app.`,
		web === "full" ? "In this chat you can search the web and fetch a page by its URL" : web === "fetch" ? "In this chat you can fetch a page by its URL (web_fetch) but can't run a web search" : "In this chat you have no web access",
		", and you have no browser to click through a site or sign in (LinkedIn activity, a site's booking flow): say which of those checks are still open rather than guessing.",
		" A message may start with <page>/crm/...</page>: the page the owner has open while asking, so \"this lead\" means that record.",
		" Keep replies short and plain; link records as /crm/<module>/<id>.",
	].join("");

// ---------- storage ----------

type ChatRow = { id: number; title: string; provider: string; model: string; updated_at: number };
const toChat = (r: ChatRow): Chat => ({ id: r.id, title: r.title, provider: provider(r.provider).id, model: r.model, updatedAt: r.updated_at });

export function listChats(): Chat[] {
	return (db().prepare("SELECT id, title, provider, model, updated_at FROM assistant_chats ORDER BY updated_at DESC LIMIT 200").all() as ChatRow[]).map(toChat);
}

export function getChat(id: number): Chat | null {
	const r = db().prepare("SELECT id, title, provider, model, updated_at FROM assistant_chats WHERE id = ?").get(id) as ChatRow | undefined;
	return r ? toChat(r) : null;
}

function rows(id: number): Row[] {
	return (db().prepare("SELECT id, role, content FROM assistant_messages WHERE chat_id = ? ORDER BY id").all(id) as { id: number; role: string; content: string }[]).map((r) => ({ id: r.id, role: r.role, content: JSON.parse(r.content) }));
}

/** What the chat looks like on screen. */
export function chatItems(id: number): Item[] {
	const c = getChat(id);
	if (!c) return [];
	const rs = rows(id);
	return c.provider === "anthropic" ? toItems(rs as Parameters<typeof toItems>[0]) : toItemsOpenAI(rs.map((r) => r.content) as Parameters<typeof toItemsOpenAI>[0]);
}

export function deleteChat(id: number) {
	db().prepare("DELETE FROM assistant_chats WHERE id = ?").run(id);
}

function append(chatId: number, role: string, content: unknown) {
	const now = Date.now();
	db().prepare("INSERT INTO assistant_messages (chat_id, role, content, created_at) VALUES (?, ?, ?, ?)").run(chatId, role, JSON.stringify(content), now);
	db().prepare("UPDATE assistant_chats SET updated_at = ? WHERE id = ?").run(now, chatId);
}

function newChat(firstText: string, p: ProviderId, model: string): Chat {
	const title = firstText.replace(/\s+/g, " ").trim().slice(0, 70) || "New chat";
	const now = Date.now();
	const r = db().prepare("INSERT INTO assistant_chats (title, provider, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(title, p, model, now, now);
	return { id: Number(r.lastInsertRowid), title, provider: p, model, updatedAt: now };
}

// ---------- tools ----------

function jsonSchema(t: AgentTool): Record<string, unknown> {
	const { $schema: _drop, ...schema } = z.toJSONSchema(z.object(t.inputSchema), { io: "input" }) as Record<string, unknown>;
	void _drop;
	return schema;
}

/** OpenAI-format providers accept a narrower JSON Schema (Gemini most of all): drop what they reject. */
function narrow(s: unknown, strict: boolean): unknown {
	if (Array.isArray(s)) return s.map((x) => narrow(x, strict));
	if (!s || typeof s !== "object") return s;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(s)) {
		if (k === "propertyNames" || k === "$schema") continue;
		if (strict && k === "additionalProperties") continue;
		out[k] = narrow(v, strict);
	}
	return out;
}

async function call(tools: AgentTool[], name: string, input: unknown): Promise<{ ok: boolean; text: string }> {
	const t = tools.find((x) => x.name === name);
	if (!t) return { ok: false, text: `Unknown tool ${name}` };
	// Streamed tool input is parsed tolerantly, so validate it before running anything.
	const parsed = z.object(t.inputSchema).safeParse(input);
	if (!parsed.success) return { ok: false, text: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
	try {
		const r = await asActor(BRAND.agent, () => t.run(parsed.data));
		return { ok: !r.isError, text: r.content.map((c) => c.text).join("\n") };
	} catch (e) {
		return { ok: false, text: e instanceof Error ? e.message : "Tool failed" };
	}
}

/** Fetching a page for providers without a server-side fetch tool. Public http(s) pages only. */
const WEB_FETCH: AgentTool = {
	name: "web_fetch",
	description: "Fetch a public web page by URL and return its text (first 30,000 characters).",
	inputSchema: { url: z.string().url() },
	run: async ({ url }: { url: string }) => {
		const u = new URL(url);
		const host = u.hostname.replace(/^\[|\]$/g, "");
		if (!/^https?:$/.test(u.protocol) || /^(localhost|.*\.local|.*\.internal)$/i.test(host) || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|f[cd]|fe80)/i.test(host))
			return { content: [{ type: "text" as const, text: "Only public http(s) pages can be fetched." }], isError: true };
		const r = await proxiedFetch(u, { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
		const html = await r.text();
		const text = html
			.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
			.replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n")
			.replace(/<[^>]+>/g, " ")
			.replace(/&nbsp;/g, " ")
			.replace(/&amp;/g, "&")
			.replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">")
			.replace(/&#39;|&apos;/g, "'")
			.replace(/&quot;/g, '"')
			.replace(/[ \t]+/g, " ")
			.replace(/\n\s*\n+/g, "\n\n")
			.trim();
		return { content: [{ type: "text" as const, text: `${r.status} ${r.url}\n\n${text.slice(0, 30000)}` }], ...(r.ok ? {} : { isError: true }) };
	},
} as unknown as AgentTool;

// ---------- the loop ----------

export async function runAssistant(chatId: number | null, said: string, emit: Emit, signal: AbortSignal, page?: string) {
	const text = page && /^\/crm(\/[\w-]+)*$/.test(page) ? `<page>${page}</page>\n${said}` : said;
	const s = assistantSettings();
	const existing = chatId ? getChat(chatId) : null;
	const pid = existing?.provider ?? s.provider;
	const p = provider(pid);
	if (!keyed(pid)) return emit({ type: "error", message: `Set ${p.env} in .env and restart the app.` });
	let chat = existing;
	if (!chat) {
		chat = newChat(said, pid, modelFor(pid));
		emit({ type: "chat", chat });
	}
	const model = chat.model || modelFor(pid);
	if (pid === "anthropic") return runAnthropic(chat.id, text, model, s.effort, s.web, emit, signal);
	return runOpenAI(chat.id, pid, text, model, s.web, emit, signal);
}

/** A stored history whose last assistant turn asked for tools that never ran (the run was stopped) gets those
 *  results added as cancelled, so the next turn is valid. Appended, never edited. */
function repairAnthropic(chatId: number, history: Row[]) {
	const last = history[history.length - 1];
	if (!last || last.role !== "assistant" || !Array.isArray(last.content)) return;
	const pending = (last.content as Block[]).filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
	if (!pending.length) return;
	const results: Anthropic.Beta.BetaToolResultBlockParam[] = pending.map((b) => ({ type: "tool_result", tool_use_id: b.id, is_error: true, content: "Cancelled: the owner stopped this run." }));
	append(chatId, "user", results);
	history.push({ id: 0, role: "user", content: results });
}

async function runAnthropic(id: number, text: string, model: string, effort: string, web: boolean, emit: Emit, signal: AbortSignal) {
	const history = rows(id);
	repairAnthropic(id, history);
	append(id, "user", text);
	const messages: Param[] = [...history.map((m) => ({ role: m.role, content: m.content }) as Param), { role: "user", content: text }];
	const tools = agentTools();
	const apiTools: Anthropic.Beta.BetaToolUnion[] = [
		...tools.map((t) => ({ name: t.name, description: t.description, input_schema: jsonSchema(t) as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true })),
		...(web ? ([{ type: "web_search_20260209", name: "web_search", max_uses: 10 }, { type: "web_fetch_20260209", name: "web_fetch", max_uses: 20 }] as Anthropic.Beta.BetaToolUnion[]) : []),
	];
	const client = new Anthropic();
	const fallback = model === "claude-opus-5-5" || model === "claude-sonnet-5-5";
	let jsonRetries = 0;

	for (let round = 0; round < MAX_ROUNDS; round++) {
		if (signal.aborted) return;
		const stream = client.beta.messages.stream(
			{
				model,
				max_tokens: 64000,
				system: `${INSTRUCTIONS()}\n\n${note(web ? "full" : "none")}`,
				tools: apiTools,
				messages,
				output_config: { effort: effort as "low" | "medium" | "high" | "xhigh" },
				cache_control: { type: "ephemeral" },
				...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
			},
			{ signal },
		);
		stream.on("text", (t) => emit({ type: "text", text: t }));
		stream.on("streamEvent", (ev) => {
			if (ev.type === "content_block_start" && (ev.content_block.type === "tool_use" || ev.content_block.type === "server_tool_use")) emit({ type: "tool", name: ev.content_block.name });
		});

		let msg: Anthropic.Beta.BetaMessage;
		try {
			msg = await stream.finalMessage();
			jsonRetries = 0;
		} catch (e) {
			if (signal.aborted) return;
			// A tool input that couldn't be parsed at all: re-issue the turn (twice at most). API errors go up.
			if (e instanceof Anthropic.APIError || jsonRetries++ >= 2) throw e;
			continue;
		}
		messages.push({ role: "assistant", content: msg.content });
		append(id, "assistant", msg.content);

		if (msg.stop_reason === "pause_turn") continue;
		if (msg.stop_reason === "refusal") return emit({ type: "error", message: "The model declined this request." });
		const uses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
		if (msg.stop_reason !== "tool_use" || !uses.length) return emit({ type: "done" });
		if (signal.aborted) return;

		const results: Anthropic.Beta.BetaToolResultBlockParam[] = await Promise.all(
			uses.map(async (u) => {
				const r = await call(tools, u.name, u.input);
				return { type: "tool_result" as const, tool_use_id: u.id, ...(r.ok ? {} : { is_error: true }), content: r.text };
			}),
		);
		messages.push({ role: "user", content: results });
		append(id, "user", results);
	}
	emit({ type: "error", message: `Stopped after ${MAX_ROUNDS} steps. Say "continue" to keep going.` });
}

function repairOpenAI(chatId: number, history: OMsg[]) {
	let i = history.length - 1;
	while (i >= 0 && history[i].role === "tool") i--;
	const a = history[i];
	if (!a || a.role !== "assistant" || !a.tool_calls?.length) return;
	const answered = new Set(history.slice(i + 1).map((m) => (m.role === "tool" ? m.tool_call_id : "")));
	for (const c of a.tool_calls)
		if (!answered.has(c.id)) {
			const m: OMsg = { role: "tool", tool_call_id: c.id, content: "Cancelled: the owner stopped this run." };
			append(chatId, "tool", m);
			history.push(m);
		}
}

async function runOpenAI(id: number, pid: ProviderId, text: string, model: string, web: boolean, emit: Emit, signal: AbortSignal) {
	const p = provider(pid);
	const history = rows(id).map((r) => r.content as OMsg);
	repairOpenAI(id, history);
	const user: OMsg = { role: "user", content: text };
	append(id, "user", user);
	const messages: OMsg[] = [...history, user];
	const tools = [...agentTools(), ...(web ? [WEB_FETCH] : [])];
	const apiTools: OpenAI.Chat.Completions.ChatCompletionTool[] = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: narrow(jsonSchema(t), pid === "google") as Record<string, unknown> } }));
	const client = new OpenAI({ apiKey: process.env[p.env]!.trim(), baseURL: p.baseURL!, ...(pid === "openrouter" ? { defaultHeaders: { "X-Title": BRAND.name } } : {}) });
	const system: OMsg = { role: "system", content: `${INSTRUCTIONS()}\n\n${note(web ? "fetch" : "none")}` };

	for (let round = 0; round < MAX_ROUNDS; round++) {
		if (signal.aborted) return;
		const stream = await client.chat.completions.create({ model, messages: [system, ...messages], tools: apiTools, stream: true }, { signal });
		let content = "";
		let finish: string | null = null;
		const calls: { id: string; name: string; args: string }[] = [];
		for await (const chunk of stream) {
			const ch = chunk.choices?.[0];
			if (!ch) continue;
			if (ch.delta?.content) {
				content += ch.delta.content;
				emit({ type: "text", text: ch.delta.content });
			}
			for (const tc of ch.delta?.tool_calls ?? []) {
				const k = tc.index ?? calls.length;
				const c = (calls[k] ??= { id: "", name: "", args: "" });
				if (tc.id) c.id = tc.id;
				if (tc.function?.name && !c.name) {
					c.name = tc.function.name;
					emit({ type: "tool", name: c.name });
				}
				if (tc.function?.arguments) c.args += tc.function.arguments;
			}
			if (ch.finish_reason) finish = ch.finish_reason;
		}
		const used = calls.filter(Boolean).map((c, k) => ({ ...c, id: c.id || `call_${round}_${k}` }));
		const msg: OMsg = { role: "assistant", content: content || null, ...(used.length ? { tool_calls: used.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: c.args || "{}" } })) } : {}) };
		messages.push(msg);
		append(id, "assistant", msg);

		if (finish === "content_filter") return emit({ type: "error", message: "The model declined this request." });
		if (!used.length) return emit({ type: "done" });
		if (signal.aborted) return;

		for (const c of used) {
			let input: unknown;
			let r: { ok: boolean; text: string };
			try {
				input = JSON.parse(c.args || "{}");
				r = await call(tools, c.name, input);
			} catch {
				r = { ok: false, text: "The tool input wasn't valid JSON. Send it again." };
			}
			const m: OMsg = { role: "tool", tool_call_id: c.id, content: r.ok ? r.text : `Error: ${r.text}` };
			messages.push(m);
			append(id, "tool", m);
		}
	}
	emit({ type: "error", message: `Stopped after ${MAX_ROUNDS} steps. Say "continue" to keep going.` });
}

export function errorText(e: unknown): string {
	// Gemini answers a bad key with a 400, not a 401.
	if (e instanceof Anthropic.AuthenticationError || e instanceof OpenAI.AuthenticationError || (e instanceof OpenAI.APIError && /api[ _-]?key/i.test(e.message))) return "The API key in .env was rejected.";
	if (e instanceof Anthropic.PermissionDeniedError || e instanceof OpenAI.PermissionDeniedError) return "This API key can't use the selected model.";
	if (e instanceof Anthropic.NotFoundError || e instanceof OpenAI.NotFoundError) return "The selected model isn't available to this API key. Pick another in Settings, Assistant.";
	if (e instanceof Anthropic.RateLimitError || e instanceof OpenAI.RateLimitError) return "Rate limited or out of credit. Try again in a minute.";
	if (e instanceof Anthropic.APIError || e instanceof OpenAI.APIError) return `API error ${e.status ?? ""}: ${e.message}`.trim();
	return e instanceof Error ? e.message : "Something went wrong";
}
