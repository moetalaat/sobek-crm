// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// The AI services the built-in assistant can use. Anthropic runs through its own API (web search and fetch as server
// tools); the rest speak the OpenAI chat format, each at its own address. A provider is usable once its key is in .env.
// Marks are the official logos (LobeHub icon pack) in public/brands; `mono` ones take the text colour.

export type ProviderId = "anthropic" | "openai" | "google" | "xai" | "deepseek" | "mistral" | "groq" | "openrouter";

export type Provider = {
	id: ProviderId;
	name: string;
	mark: string;
	mono: boolean;
	env: string;
	/** Optional env var that sets the starting model. */
	modelEnv: string;
	defaultModel: string;
	/** OpenAI-format endpoint; null for Anthropic's own API. */
	baseURL: string | null;
	keysUrl: string;
};

export const PROVIDERS: Provider[] = [
	{ id: "anthropic", name: "Anthropic", mark: "/brands/claude.svg", mono: false, env: "ANTHROPIC_API_KEY", modelEnv: "ANTHROPIC_MODEL", defaultModel: "claude-opus-5-5", baseURL: null, keysUrl: "https://console.anthropic.com/settings/keys" },
	{ id: "openai", name: "OpenAI", mark: "/brands/openai.svg", mono: true, env: "OPENAI_API_KEY", modelEnv: "OPENAI_MODEL", defaultModel: "gpt-5", baseURL: "https://api.openai.com/v1", keysUrl: "https://platform.openai.com/api-keys" },
	{ id: "google", name: "Google Gemini", mark: "/brands/gemini.svg", mono: false, env: "GEMINI_API_KEY", modelEnv: "GEMINI_MODEL", defaultModel: "gemini-2.5-pro", baseURL: "https://generativelanguage.googleapis.com/v1beta/openai", keysUrl: "https://aistudio.google.com/apikey" },
	{ id: "xai", name: "xAI", mark: "/brands/xai.svg", mono: true, env: "XAI_API_KEY", modelEnv: "XAI_MODEL", defaultModel: "grok-4", baseURL: "https://api.x.ai/v1", keysUrl: "https://console.x.ai" },
	{ id: "deepseek", name: "DeepSeek", mark: "/brands/deepseek.svg", mono: false, env: "DEEPSEEK_API_KEY", modelEnv: "DEEPSEEK_MODEL", defaultModel: "deepseek-chat", baseURL: "https://api.deepseek.com/v1", keysUrl: "https://platform.deepseek.com/api_keys" },
	{ id: "mistral", name: "Mistral", mark: "/brands/mistral.svg", mono: false, env: "MISTRAL_API_KEY", modelEnv: "MISTRAL_MODEL", defaultModel: "mistral-large-latest", baseURL: "https://api.mistral.ai/v1", keysUrl: "https://console.mistral.ai/api-keys" },
	{ id: "groq", name: "Groq", mark: "/brands/groq.svg", mono: true, env: "GROQ_API_KEY", modelEnv: "GROQ_MODEL", defaultModel: "openai/gpt-oss-120b", baseURL: "https://api.groq.com/openai/v1", keysUrl: "https://console.groq.com/keys" },
	{ id: "openrouter", name: "OpenRouter", mark: "/brands/openrouter.svg", mono: true, env: "OPENROUTER_API_KEY", modelEnv: "OPENROUTER_MODEL", defaultModel: "anthropic/claude-opus-5.5", baseURL: "https://openrouter.ai/api/v1", keysUrl: "https://openrouter.ai/keys" },
];

export const provider = (id: string): Provider => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

export const ANTHROPIC_MODELS = [
	{ id: "claude-opus-5-5", label: "Claude Opus 5.5" },
	{ id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
	{ id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
];

/** What a model id reads as in the picker. */
export function modelLabel(id: string): string {
	return ANTHROPIC_MODELS.find((m) => m.id === id)?.label ?? id;
}
