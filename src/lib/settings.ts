// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ANTHROPIC_MODELS, PROVIDERS, provider, type ProviderId } from "./agent/providers";
import { db } from "./db";

// Settings the owner edits in the app (Settings). Guide texts fall back to the defaults in docs/*.md.

export const GUIDE_KEYS = ["profile", "playbook", "pitch"] as const;
export type GuideKey = (typeof GUIDE_KEYS)[number];

export const EFFORTS = ["low", "medium", "high", "xhigh"] as const;
export type Effort = (typeof EFFORTS)[number];

/** provider: the one new chats use. model: that provider's model. effort applies to Anthropic; web to every provider. */
export type AssistantSettings = { provider: ProviderId; model: string; effort: Effort; web: boolean };

function get(key: string): string | null {
	const r = db().prepare("SELECT value FROM app_settings WHERE key = ?").get(key) as { value: string } | undefined;
	return r ? r.value : null;
}

function set(key: string, value: string | null) {
	if (value === null) db().prepare("DELETE FROM app_settings WHERE key = ?").run(key);
	else db().prepare("INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(key, value, Date.now());
}

/** Other modules' own keys (whatsapp.*), stored the same way. */
export const readSetting = get;
export const writeSetting = set;

export function defaultGuide(k: GuideKey): string {
	try {
		return readFileSync(path.join(process.cwd(), "docs", `${k}.md`), "utf8").replace(/\r\n/g, "\n");
	} catch {
		return "";
	}
}

export function guideText(k: GuideKey): { text: string; custom: boolean } {
	const v = get(`guide.${k}`);
	return v !== null ? { text: v, custom: true } : { text: defaultGuide(k), custom: false };
}

/** null resets to the default. */
export function saveGuide(k: GuideKey, text: string | null) {
	set(`guide.${k}`, text === null || text.trim() === defaultGuide(k).trim() ? null : text);
}

/** True while the profile still has its blank template answers. */
export function profileBlank(): boolean {
	const t = guideText("profile").text;
	const lines = t.split("\n").filter((l) => /^- [^:]+:/.test(l));
	return !lines.length || lines.every((l) => /:\s*$/.test(l));
}

export const keyed = (id: ProviderId) => !!process.env[provider(id).env]?.trim();
export const keyedProviders = () => PROVIDERS.filter((p) => keyed(p.id)).map((p) => p.id);
export const assistantReady = () => keyedProviders().length > 0;

/** The model a provider uses: picked in Settings, else its env var, else its default. */
export function modelFor(id: ProviderId): string {
	const p = provider(id);
	return get(`assistant.model.${id}`) ?? (process.env[p.modelEnv]?.trim() || undefined) ?? (id === "anthropic" ? process.env.ASSISTANT_MODEL?.trim() || undefined : undefined) ?? p.defaultModel;
}

export function assistantSettings(): AssistantSettings {
	const saved = get("assistant.provider") as ProviderId | null;
	const id = saved && PROVIDERS.some((p) => p.id === saved) && keyed(saved) ? saved : (keyedProviders()[0] ?? "anthropic");
	const effort = (get("assistant.effort") ?? "high") as Effort;
	return { provider: id, model: modelFor(id), effort: EFFORTS.includes(effort) ? effort : "high", web: get("assistant.web") !== "off" };
}

export function saveAssistant(p: { provider?: string; model?: { provider: string; id: string }; effort?: string; web?: boolean }) {
	if (p.provider !== undefined && PROVIDERS.some((x) => x.id === p.provider)) set("assistant.provider", p.provider);
	if (p.model && PROVIDERS.some((x) => x.id === p.model!.provider) && p.model.id.trim()) set(`assistant.model.${p.model.provider}`, p.model.id.trim().slice(0, 120));
	if (p.effort !== undefined && (EFFORTS as readonly string[]).includes(p.effort)) set("assistant.effort", p.effort);
	if (p.web !== undefined) set("assistant.web", p.web ? "on" : "off");
}

/** Every provider as the screens show it: mark, env var, whether its key is set, its model. */
export const providerInfos = () => PROVIDERS.map((p) => ({ id: p.id, name: p.name, mark: p.mark, mono: p.mono, env: p.env, keysUrl: p.keysUrl, keyed: keyed(p.id), model: modelFor(p.id) }));

const modelCache =new Map<ProviderId, { at: number; ids: string[] }>();

/** The models a provider's key can use, from its /models list (cached 10 min). Anthropic's are fixed. */
export async function providerModels(id: ProviderId): Promise<string[]> {
	const p = provider(id);
	if (!p.baseURL) return ANTHROPIC_MODELS.map((m) => m.id);
	const key = process.env[p.env]?.trim();
	if (!key) return [];
	const hit = modelCache.get(id);
	if (hit && Date.now() - hit.at < 600_000) return hit.ids;
	try {
		const r = await fetch(`${p.baseURL}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
		if (!r.ok) return [];
		const j = (await r.json()) as { data?: { id: string }[] };
		const ids = (j.data ?? []).map((m) => m.id.replace(/^models\//, "")).sort();
		modelCache.set(id, { at: Date.now(), ids });
		return ids;
	} catch {
		return [];
	}
}
