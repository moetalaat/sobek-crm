// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { fetch as undiciFetch, ProxyAgent, type RequestInit as UndiciRequestInit } from "undici";

// Reading other people's websites (site audits, the assistant's web_fetch) goes through the scraping proxy, so it
// never leaves from the server's own IP. API calls (AI providers, PageSpeed) don't use this. With
// SCRAPER_PROXY_REQUIRED=1 (for a server), these reads fail without a proxy instead of going direct; local development
// without a proxy reads directly. undici's own fetch is used with its ProxyAgent, so both come from the same undici version.

const g = globalThis as unknown as { __scrapeAgent?: { url: string; agent: ProxyAgent } };

function agent(): ProxyAgent | null {
	const url = process.env.SCRAPER_PROXY?.trim();
	if (!url) {
		if (process.env.SCRAPER_PROXY_REQUIRED === "1") throw new Error("SCRAPER_PROXY is not set: website reads only go through the scraping proxy");
		return null;
	}
	if (g.__scrapeAgent?.url !== url) g.__scrapeAgent = { url, agent: new ProxyAgent(url) };
	return g.__scrapeAgent.agent;
}

/** fetch() for reading other sites, through the scraping proxy. GET and HEAD get one retry when a connection drops. */
export async function proxiedFetch(url: string | URL, init: RequestInit = {}): Promise<Response> {
	const dispatcher = agent();
	if (!dispatcher) return fetch(url, init);
	const go = () => undiciFetch(url, { ...(init as UndiciRequestInit), dispatcher }) as unknown as Promise<Response>;
	try {
		return await go();
	} catch (e) {
		const method = (init.method ?? "GET").toUpperCase();
		if ((method !== "GET" && method !== "HEAD") || init.signal?.aborted) throw e;
		// The proxy switches IP every few minutes and drops open connections; a new one goes out on the new IP.
		await new Promise((r) => setTimeout(r, 3000));
		return go();
	}
}
