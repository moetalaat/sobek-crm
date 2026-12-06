// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { db } from "../db";
import { getRecord } from "../crm";
import { analyzeSeo } from "./seo/engine";
import { enqueue, fresh, getSnap, openJob, putSnap, lastJob } from "./store";
import { CTR, domainOf, mapsKey, norm, PACK, serpKey, siteKey, type Analysis, type Competitor, type Fix, type KeywordRow, type MapsResult, type Place, type SerpResult, type SiteFacts, type SiteSnap } from "./types";
import { proxiedFetch } from "@/lib/net";

// An analysis compares one CRM record (a lead, contact or account) with its local rivals: the businesses Google Maps
// shows for the niche in that city. Everything is computed on read from snapshots, so a refresh only re-collects what
// is stale, and the same Maps search, SERP and site audits serve every record in that niche and city.

const RIVALS = 5;

// ---------- site audits (server side, no browser) ----------

const running = new Set<string>();
let active = 0;
const waiting: (() => void)[] = [];
const slot = async () => {
	// Two audits at a time: they go through the scraping proxy, whose connections the browser worker shares.
	if (active < 2) return void active++;
	await new Promise<void>((r) => waiting.push(r));
	active++;
};
const release = () => {
	active--;
	waiting.shift()?.();
};

/** Audits a site's home page in the background unless fresh or already running. */
export function auditSite(url: string, force = false) {
	const domain = domainOf(url);
	if (!domain) return;
	const key = siteKey(domain);
	if (running.has(key) || (!force && fresh(key))) return;
	running.add(key);
	void (async () => {
		await slot();
		try {
			const r = await analyzeSeo(url);
			let schema = false;
			try {
				const html = await (await proxiedFetch(r.url, { signal: AbortSignal.timeout(10000), headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" } })).text();
				schema = /application\/ld\+json/i.test(html);
			} catch {}
			const facts: SiteFacts = {
				url: r.url,
				overall: r.overallScore,
				scores: r.scores,
				title: r.title.text,
				titleStatus: r.title.status,
				metaDescription: r.metaDescription.text,
				metaStatus: r.metaDescription.status,
				h1: r.headings.filter((h) => h.level === 1).map((h) => h.text).slice(0, 5),
				wordCount: r.wordCount,
				imagesMissingAlt: r.images.missingAlt,
				images: r.images.total,
				hasSitemap: r.technical.hasSitemap,
				hasViewport: r.mobile.hasViewportMeta,
				https: r.url.startsWith("https://"),
				responseTimeMs: r.responseTimeMs,
				pageWeightKb: r.performance?.pageWeightKb ?? null,
				requests: r.performance?.requestCount ?? null,
				speedScore: r.pagespeed.mobile?.score ?? r.performance?.score ?? null,
				internalLinks: r.links.internal,
				topKeywords: r.keywordDensity.slice(0, 8).map((k) => k.keyword),
				schema,
			};
			putSnap(key, "site", { ok: true, facts } satisfies SiteSnap);
		} catch (e) {
			putSnap(key, "site", { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Could not load the site", url } satisfies SiteSnap);
		} finally {
			running.delete(key);
			release();
		}
	})();
}

// ---------- analyses ----------

type Row = { record_id: number; niche: string; location: string; keywords: string; self_key: string | null; started_at: number };

export function defaultKeywords(niche: string, location: string): string[] {
	const city = location.split(",")[0].trim();
	const n = niche.trim().toLowerCase();
	return [`${n} ${city}`.toLowerCase(), `best ${n} in ${city}`.toLowerCase(), `${n} near me`];
}

/** Where a record is: its city and country fields, else the account's. */
export function locationOf(recordId: number): string {
	const r = getRecord(recordId);
	if (!r) return "";
	const acc = typeof r.data.account === "number" ? getRecord(r.data.account) : null;
	const d = { ...(acc?.data ?? {}), ...r.data };
	return [d.city, d.country].filter(Boolean).join(", ");
}

export function startAnalysis(recordId: number, input: { niche: string; location: string; keywords?: string[]; force?: boolean }) {
	const niche = input.niche.trim();
	const location = input.location.trim();
	const keywords = (input.keywords?.map((k) => k.trim()).filter(Boolean) ?? defaultKeywords(niche, location)).slice(0, 10);
	db()
		.prepare(
			`INSERT INTO intel_analyses (record_id, niche, location, keywords, started_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT(record_id) DO UPDATE SET niche = excluded.niche, location = excluded.location, keywords = excluded.keywords, started_at = excluded.started_at`,
		)
		.run(recordId, niche, location, JSON.stringify(keywords), Date.now());
	enqueue("maps", { query: niche, location, limit: 20 }, mapsKey(niche, location), input.force);
	keywords.forEach((k) => enqueue("serp", { keyword: k, location }, serpKey(k, location), input.force));
	const rec = getRecord(recordId);
	const site = rec?.data.website ? String(rec.data.website) : null;
	if (site) auditSite(site, input.force);
	ensureAudits(recordId, input.force);
	return getAnalysis(recordId);
}

function analysisRow(recordId: number): Row | null {
	return (db().prepare("SELECT * FROM intel_analyses WHERE record_id = ?").get(recordId) as unknown as Row | undefined) ?? null;
}

/** The record's own place in the Maps results: same website domain, same Maps link, or the same business name. */
function findSelf(recordId: number, places: Place[]): Place | null {
	const r = getRecord(recordId);
	if (!r) return null;
	const acc = typeof r.data.account === "number" ? getRecord(r.data.account) : null;
	const domain = domainOf(String(r.data.website ?? acc?.data.website ?? ""));
	const maps = String(r.data.google ?? acc?.data.google ?? "");
	const names = [r.data.company, r.module === "accounts" ? r.data.name : null, acc?.data.name].filter(Boolean).map((x) => norm(String(x)));
	return (
		places.find((p) => domain && domainOf(p.website) === domain) ??
		places.find((p) => maps && p.mapsUrl && maps.includes(p.mapsUrl.split("?")[0].slice(0, 60))) ??
		places.find((p) => names.includes(norm(p.name))) ??
		null
	);
}

/** Once the Maps search is in, audit every rival's site (and the record's). */
function ensureAudits(recordId: number, force = false) {
	const a = analysisRow(recordId);
	if (!a) return;
	const maps = getSnap<MapsResult>(mapsKey(a.niche, a.location));
	if (!maps) return;
	const self = findSelf(recordId, maps.data.places);
	const rivals = maps.data.places.filter((p) => p !== self && !p.sponsored).slice(0, RIVALS);
	const rec = getRecord(recordId);
	for (const url of [rec?.data.website ? String(rec.data.website) : self?.website, ...rivals.map((p) => p.website)]) if (url) auditSite(url, force);
}

function siteOf(url: string | null | undefined): { site: SiteFacts | null; error: string | null; pending: boolean } {
	const d = domainOf(url);
	if (!d) return { site: null, error: null, pending: false };
	const s = getSnap<SiteSnap>(siteKey(d));
	if (!s) return { site: null, error: null, pending: running.has(siteKey(d)) || true };
	return s.data.ok ? { site: s.data.facts, error: null, pending: false } : { site: null, error: s.data.error, pending: false };
}

export function getAnalysis(recordId: number): Analysis | null {
	const a = analysisRow(recordId);
	if (!a) return null;
	ensureAudits(recordId);
	const keywords = JSON.parse(a.keywords) as string[];
	const rec = getRecord(recordId);
	const errors: string[] = [];
	let pending = 0;

	const mk = mapsKey(a.niche, a.location);
	const maps = getSnap<MapsResult>(mk);
	if (!maps) {
		if (openJob(mk)) pending++;
		else if (lastJob(mk)?.status === "error") errors.push(`Maps search failed: ${lastJob(mk)?.error}`);
	}
	const places = maps?.data.places ?? [];
	const selfPlace = findSelf(recordId, places);
	const rivalsP = places.filter((p) => p !== selfPlace && !p.sponsored).slice(0, RIVALS);

	const serps = keywords.map((k) => {
		const key = serpKey(k, a.location);
		const s = getSnap<SerpResult>(key);
		if (!s) {
			if (openJob(key)) pending++;
			else if (lastJob(key)?.status === "error") errors.push(`"${k}" search failed: ${lastJob(key)?.error}`);
		}
		return { keyword: k, data: s?.data ?? null, at: s?.at ?? null };
	});

	const selfSite = rec?.data.website ? String(rec.data.website) : (selfPlace?.website ?? null);
	const comp = (p: Place | null, self: boolean, key: string): Competitor => {
		const website = self ? selfSite : (p?.website ?? null);
		const s = siteOf(website);
		if (s.pending && website) pending++;
		return {
			key,
			name: self ? (rec?.name ?? p?.name ?? "You") : p!.name,
			self,
			website,
			domain: domainOf(website),
			mapsRank: p?.rank ?? null,
			rating: p?.rating ?? null,
			reviews: p?.reviews ?? null,
			category: p?.category ?? null,
			site: s.site,
			siteError: s.error,
			visibility: 0,
			top10: 0,
			inPack: 0,
		};
	};
	const self = comp(selfPlace, true, "self");
	const rivals = rivalsP.map((p, i) => comp(p, false, `r${i}`));
	const all = [self, ...rivals];

	// Keyword positions per competitor: organic by domain, map pack by domain or name.
	const rows: KeywordRow[] = serps.map(({ keyword, data }) => {
		const pos: KeywordRow["pos"] = {};
		for (const c of all) {
			const organic = data?.organic.find((o) => c.domain && o.domain === c.domain)?.position ?? null;
			const local = data?.local.find((l) => (c.domain && l.domain === c.domain) || norm(l.name) === norm(c.name))?.position ?? null;
			pos[c.key] = { organic, local };
		}
		const lead = data?.local[0]?.name ?? data?.organic[0]?.domain ?? null;
		return { keyword, done: !!data, pos, leader: lead };
	});
	for (const c of all) {
		c.top10 = rows.filter((r) => (r.pos[c.key]?.organic ?? 99) <= 10).length;
		c.inPack = rows.filter((r) => r.pos[c.key]?.local != null).length;
		c.visibility = rows.reduce((s, r) => s + CTR(r.pos[c.key]?.organic ?? null) + PACK(r.pos[c.key]?.local ?? null), 0);
	}
	const top = Math.max(...all.map((c) => c.visibility), 0.0001);
	for (const c of all) c.visibility = Math.round((c.visibility / top) * 100);

	const stamps = [maps?.at, ...serps.map((s) => s.at)].filter((x): x is number => !!x);
	return {
		recordId,
		niche: a.niche,
		location: a.location,
		keywords,
		startedAt: a.started_at,
		pending,
		errors,
		self,
		rivals,
		rows,
		fixes: fixesFor(self, rivals, rows, !!maps),
		updatedAt: stamps.length ? Math.max(...stamps) : null,
	};
}

const avg = (xs: (number | null)[]) => {
	const v = xs.filter((x): x is number => x != null);
	return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** What to fix first, from the gaps against the rivals. Plain rules, ranked by how much each one costs them. */
function fixesFor(self: Competitor, rivals: Competitor[], rows: KeywordRow[], haveMaps: boolean): Fix[] {
	const out: Fix[] = [];
	const s = self.site;
	// Typical rival, not the outlier: the median review count of the rivals.
	const revs = rivals.map((r) => r.reviews ?? 0).sort((a, b) => a - b);
	const medRev = revs.length ? revs[Math.floor(revs.length / 2)] : 0;
	const avgRating = avg(rivals.map((r) => r.rating));
	if (!self.website) out.push({ impact: "high", title: "No website on your Google listing", detail: "People who find you on Maps have nowhere to go to book or learn more. Every rival in the top results links a site." });
	if (haveMaps && self.mapsRank == null) out.push({ impact: "high", title: "Not in the Maps results for your main search", detail: `You don't show in the first ${rivals.length + 5} Google Maps results for this search, where most local customers pick.` });
	else if (self.mapsRank && self.mapsRank > 3) out.push({ impact: "high", title: `Number ${self.mapsRank} on Google Maps`, detail: "The top 3 Maps results take most of the calls. Reviews, a complete profile and local pages on your site move you up." });
	if (self.reviews != null && medRev > (self.reviews ?? 0) * 1.5)
		out.push({ impact: "high", title: `Fewer reviews than the practices around you`, detail: `You have ${self.reviews} Google reviews; a typical practice in the top results has ${medRev}. A simple ask-after-visit routine closes this gap fastest.` });
	if (self.rating != null && avgRating != null && self.rating < avgRating - 0.25)
		out.push({ impact: "medium", title: `Rating below the area average (${self.rating} vs ${avgRating.toFixed(1)})`, detail: "Replying to every review and asking happy customers for one lifts the average." });
	const missing = rows.filter((r) => r.done && r.pos.self?.organic == null && r.pos.self?.local == null).map((r) => `"${r.keyword}"`);
	if (missing.length) out.push({ impact: "high", title: `Invisible for ${missing.length} of ${rows.length} key searches`, detail: `Not in the top results or the map pack for ${missing.join(", ")}.` });
	if (s) {
		if (s.speedScore != null && s.speedScore < 50) out.push({ impact: "medium", title: "Slow website", detail: `Speed score ${s.speedScore}/100${s.pageWeightKb ? `, ${(s.pageWeightKb / 1024).toFixed(1)} MB page` : ""}. Slow pages lose visitors and rank lower on phones.` });
		if (s.titleStatus !== "ok") out.push({ impact: "medium", title: s.titleStatus === "missing" ? "Home page has no title" : "Home page title needs work", detail: `Google shows the title in results. ${s.title ? `Now: "${s.title}".` : ""} It should name the service and the city.` });
		if (s.metaStatus !== "ok") out.push({ impact: "low", title: "Search description missing or the wrong length", detail: "The meta description is the line under your name in Google; a clear one gets more clicks." });
		if (!s.h1.length) out.push({ impact: "medium", title: "No main heading (H1)", detail: "The page has no H1, so Google has to guess what it is about." });
		if (s.wordCount < 300) out.push({ impact: "medium", title: "Very little text on the home page", detail: `About ${s.wordCount} words. Pages that explain services, areas and prices rank for more searches.` });
		if (!s.hasViewport) out.push({ impact: "high", title: "Not set up for phones", detail: "The page has no mobile viewport, so it renders as a shrunken desktop page on phones." });
		if (!s.schema) out.push({ impact: "low", title: "No structured data", detail: "Local business markup helps Google show your hours, rating and address." });
		if (s.imagesMissingAlt > 3) out.push({ impact: "low", title: `${s.imagesMissingAlt} images without descriptions`, detail: "Alt text helps image search and accessibility." });
		if (!s.hasSitemap) out.push({ impact: "low", title: "No sitemap", detail: "A sitemap helps Google find every page." });
		if (!s.https) out.push({ impact: "high", title: "Site is not secure (no HTTPS)", detail: "Browsers mark it as not secure and Google ranks it lower." });
		const rivalAvg = avg(rivals.map((r) => r.site?.overall ?? null));
		if (rivalAvg != null && s.overall < rivalAvg - 10) out.push({ impact: "medium", title: `Site health ${s.overall} vs ${Math.round(rivalAvg)} for rivals`, detail: "Rivals' sites are in better technical shape, which adds up across every search." });
	}
	const order = { high: 0, medium: 1, low: 2 };
	return out.sort((a, b) => order[a.impact] - order[b.impact]);
}
