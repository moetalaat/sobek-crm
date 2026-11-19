// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { fresh, getSnap, putSnap } from "./store";
import { domainOf } from "./types";

// Google Lighthouse through the PageSpeed Insights API (mobile), the same test Google's own tools use.
// Cached per domain as lh:<domain>.

export type Lighthouse = {
	url: string;
	performance: number | null;
	seo: number | null;
	accessibility: number | null;
	bestPractices: number | null;
	lcpMs: number | null;
	cls: number | null;
	tbtMs: number | null;
	weightKb: number | null;
	/** Chrome field data (real visitors) when Google has enough of it */
	fieldLcpMs: number | null;
	error?: string;
};

const running = new Set<string>();
let active = 0;
const queue: (() => void)[] = [];

export const lhKey = (domain: string) => `lh:${domain}`;
export const getLighthouse = (url: string | null | undefined) => {
	const d = domainOf(url);
	return d ? (getSnap<Lighthouse>(lhKey(d))?.data ?? null) : null;
};
export const lighthousePending = (url: string | null | undefined) => {
	const d = domainOf(url);
	return !!d && running.has(lhKey(d));
};

export function runLighthouse(url: string, force = false) {
	const key = process.env.PAGESPEED_API_KEY;
	const d = domainOf(url);
	if (!key || !d) return;
	const k = lhKey(d);
	if (running.has(k) || (!force && fresh(k))) return;
	running.add(k);
	void (async () => {
		if (active >= 2) await new Promise<void>((r) => queue.push(r));
		active++;
		try {
			const params = new URLSearchParams({ url, strategy: "mobile", key });
			for (const c of ["performance", "seo", "accessibility", "best-practices"]) params.append("category", c);
			let res: Response | null = null;
			for (let i = 0; i < 2; i++) {
				res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, { signal: AbortSignal.timeout(120000) });
				if (res.ok || res.status < 500) break;
				await new Promise((r) => setTimeout(r, 6000));
			}
			if (!res?.ok) throw new Error(`PageSpeed ${res?.status}`);
			const j = (await res.json()) as {
				lighthouseResult?: { categories?: Record<string, { score: number | null }>; audits?: Record<string, { numericValue?: number }> };
				loadingExperience?: { metrics?: Record<string, { percentile?: number }> };
			};
			const c = j.lighthouseResult?.categories ?? {};
			const a = j.lighthouseResult?.audits ?? {};
			const sc = (k: string) => (c[k]?.score == null ? null : Math.round((c[k].score as number) * 100));
			putSnap(k, "lh", {
				url,
				performance: sc("performance"),
				seo: sc("seo"),
				accessibility: sc("accessibility"),
				bestPractices: sc("best-practices"),
				lcpMs: a["largest-contentful-paint"]?.numericValue ?? null,
				cls: a["cumulative-layout-shift"]?.numericValue ?? null,
				tbtMs: a["total-blocking-time"]?.numericValue ?? null,
				weightKb: a["total-byte-weight"]?.numericValue != null ? Math.round((a["total-byte-weight"].numericValue as number) / 1024) : null,
				fieldLcpMs: j.loadingExperience?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
			} satisfies Lighthouse);
		} catch (e) {
			putSnap(k, "lh", { url, performance: null, seo: null, accessibility: null, bestPractices: null, lcpMs: null, cls: null, tbtMs: null, weightKb: null, fieldLcpMs: null, error: e instanceof Error ? e.message : "failed" } satisfies Lighthouse);
		} finally {
			running.delete(k);
			active--;
			queue.shift()?.();
		}
	})();
}
