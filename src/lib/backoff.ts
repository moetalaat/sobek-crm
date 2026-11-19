// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";

// Password attempts per IP: 5 misses in 15 min, then locked for 1 min, 5 min, 30 min, 2 h, 24 h.
const LADDER = [60e3, 300e3, 1800e3, 7200e3, 86400e3];
type Bucket = { fails: number[]; tier: number; until: number };
const g = globalThis as unknown as { __crmBackoff?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (g.__crmBackoff ??= new Map());

export function clientIp(h: Headers): string {
	return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? "local";
}

/** Seconds this IP must still wait, 0 when it may try. */
export function lockedFor(ip: string): number {
	const b = buckets.get(ip);
	return b && b.until > Date.now() ? Math.ceil((b.until - Date.now()) / 1000) : 0;
}

export function failed(ip: string) {
	const now = Date.now();
	const b = buckets.get(ip) ?? { fails: [], tier: 0, until: 0 };
	b.fails = b.fails.filter((t) => now - t < 15 * 60e3).concat(now);
	if (b.fails.length >= 5) {
		b.until = now + LADDER[Math.min(b.tier, LADDER.length - 1)];
		b.tier++;
		b.fails = [];
	}
	buckets.set(ip, b);
}

export const succeeded = (ip: string) => buckets.delete(ip);
