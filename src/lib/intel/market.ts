// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { getRecord } from "../crm";
import { db } from "../db";
import { auditSite } from "./analyze";
import { getLighthouse, lighthousePending, runLighthouse, type Lighthouse } from "./lighthouse";
import { keywordPack, platformsFor } from "./packs";
import { enqueue, getSnap, lastJob, openJob } from "./store";
import { CTR, domainOf, mapsKey, norm, PACK, serpKey, siteKey, type MapsResult, type Place, type PlaceDetail, type ReviewSample, type SerpResult, type SiteFacts, type SiteSnap } from "./types";

// The market report: one business judged against every competitor around it.
// Each number gets a benchmark (local median, the leader, or a target), a rank out of everyone measured, and a
// verdict. Everything is computed on read from cached snapshots.

const RADIUS_KM = 6;
const MAX_RIVALS = 25;
const DEEP = 10; // rivals that also get Lighthouse and a site audit

export type Biz = {
	key: string;
	name: string;
	self: boolean;
	distanceKm: number | null;
	mapsRank: number | null;
	rating: number | null;
	reviews: number | null;
	lowShare: number | null;
	histogram: number[] | null;
	claimed: boolean | null;
	website: string | null;
	domain: string | null;
	mapsUrl: string | null;
	pack: number;
	top3: number;
	top10: number;
	visibility: number;
	lh: Lighthouse | null;
	site: SiteFacts | null;
};
export type Verdict = "ahead" | "behind" | "even" | "none";
export type Metric = {
	key: string;
	label: string;
	icon: string;
	you: number | null;
	youText: string;
	bench: number | null;
	benchText: string;
	benchKind: string;
	rank: number | null;
	of: number;
	verdict: Verdict;
	lowerIsBetter?: boolean;
	note?: string;
};
export type SearchRow = { keyword: string; done: boolean; organic: number | null; local: number | null; packLeader: string | null; best: { name: string; pos: number } | null };
export type Winner = { name: string; self: boolean; n: number };
export type Listing = { key: string; name: string; found: boolean; url: string | null };
export type H2H = { rival: Biz; rows: { label: string; you: string; them: string; lead: "you" | "them" | "even" | "none" }[]; youLead: number; theyLead: number };
export type MarketFix = { impact: "high" | "medium" | "low"; title: string; detail: string; you?: number | null; target?: number | null; lowerIsBetter?: boolean };
export type Market = {
	recordId: number;
	name: string;
	niche: string;
	area: string;
	location: string;
	startedAt: number;
	updatedAt: number | null;
	pending: number;
	waiting: string[];
	errors: string[];
	self: Biz | null;
	rivals: Biz[];
	scorecard: Metric[];
	searches: SearchRow[];
	winners: { top3: Winner[]; pack: Winner[]; speed: Winner[] };
	listings: Listing[];
	h2h: H2H | null;
	fixes: MarketFix[];
	reviews: { sample: ReviewSample[]; histogram: number[] | null; localLowShare: number | null; replied: number; sampled: number };
};

type Row = { record_id: number; niche: string; area: string; location: string; started_at: number };
const row = (id: number) => (db().prepare("SELECT * FROM intel_markets WHERE record_id = ?").get(id) as unknown as Row | undefined) ?? null;

const selfKey = (id: number) => `place:r${id}`;
const atKey = (niche: string, p: { lat: number; lng: number }) => mapsKey(niche, `@${p.lat.toFixed(3)},${p.lng.toFixed(3)}`);
const brandKw = (name: string, city: string) => `${name} ${city}`.toLowerCase();

function km(a: { lat?: number; lng?: number }, b: { lat?: number; lng?: number }) {
	if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
	const R = 6371;
	const t = Math.PI / 180;
	const x = Math.sin(((b.lat - a.lat) * t) / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(((b.lng - a.lng) * t) / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(x));
}

export function startMarket(recordId: number, input: { niche: string; area?: string; force?: boolean }) {
	const r = getRecord(recordId);
	if (!r) throw new Error("No such record");
	const city = String(r.data.city ?? "");
	const country = String(r.data.country ?? "");
	const area = (input.area?.trim() || city).trim();
	const location = [...new Set([area, city, country].filter(Boolean))].join(", ");
	db()
		.prepare(
			`INSERT INTO intel_markets (record_id, niche, area, location, started_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT(record_id) DO UPDATE SET niche = excluded.niche, area = excluded.area, location = excluded.location, started_at = excluded.started_at`,
		)
		.run(recordId, input.niche.trim(), area, location, Date.now());
	enqueue("place", { name: r.name, mapsUrl: r.data.google ?? null, query: `${r.name} ${String(r.data.description ?? "").split("·").pop()?.trim() || city}` }, selfKey(recordId), input.force);
	for (const k of keywordPack(input.niche, area)) enqueue("serp", { keyword: k, location }, serpKey(k, location), input.force);
	enqueue("serp", { keyword: brandKw(r.name, city), location }, serpKey(brandKw(r.name, city), location), input.force);
	if (r.data.website) {
		runLighthouse(String(r.data.website), input.force);
		auditSite(String(r.data.website), input.force);
	}
	return getMarket(recordId, input.force);
}

const median = (xs: (number | null | undefined)[]) => {
	const v = xs.filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
	if (!v.length) return null;
	const m = Math.floor(v.length / 2);
	return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const lowShare = (h?: number[] | null) => {
	if (!h) return null;
	const t = h.reduce((a, b) => a + b, 0);
	return t ? ((h[3] + h[4]) / t) * 100 : null;
};

export function getMarket(recordId: number, force = false): Market | null {
	const m = row(recordId);
	const rec = getRecord(recordId);
	if (!m || !rec) return null;
	const waiting: string[] = [];
	const errors: string[] = [];
	const need = (key: string, label: string) => {
		if (openJob(key)) waiting.push(label);
		else if (lastJob(key)?.status === "error") errors.push(`${label}: ${lastJob(key)?.error}`);
	};

	// The business itself.
	const me = getSnap<PlaceDetail>(selfKey(recordId))?.data ?? null;
	if (!me) need(selfKey(recordId), "Google profile");

	// Its neighbourhood, searched around its own coordinates.
	let near: Place[] = [];
	if (me?.lat != null && me.lng != null) {
		const k = atKey(m.niche, { lat: me.lat, lng: me.lng });
		const snap = getSnap<MapsResult>(k);
		if (!snap) {
			enqueue("maps", { query: m.niche, location: m.area, limit: 40, at: { lat: me.lat, lng: me.lng } }, k, force);
			need(k, "Nearby competitors");
		} else near = snap.data.places;
	}

	const myDomain = domainOf(String(rec.data.website ?? me?.website ?? ""));
	const isMe = (p: Place) => (myDomain && domainOf(p.website) === myDomain) || norm(p.name) === norm(me?.name ?? rec.name);
	const rivalsP = near
		.filter((p) => !p.sponsored && !isMe(p))
		.map((p) => ({ p, d: me ? km(me, p) : null }))
		.filter((x) => x.d == null || x.d <= RADIUS_KM)
		.sort((a, b) => (a.d ?? 99) - (b.d ?? 99))
		.slice(0, MAX_RIVALS);
	const selfRank = near.filter((p) => !p.sponsored).findIndex(isMe);

	// Deep checks for the business and the nearest rivals that have a site.
	const deep = [String(rec.data.website ?? me?.website ?? ""), ...rivalsP.filter((x) => x.p.website).slice(0, DEEP).map((x) => x.p.website!)].filter(Boolean);
	for (const u of deep) {
		runLighthouse(u, force);
		auditSite(u, force);
	}

	// Searches.
	const pack = keywordPack(m.niche, m.area);
	const serps = pack.map((k) => {
		const key = serpKey(k, m.location);
		const s = getSnap<SerpResult>(key)?.data ?? null;
		if (!s) need(key, `"${k}"`);
		return { keyword: k, s };
	});
	const brand = getSnap<SerpResult>(serpKey(brandKw(rec.name, String(rec.data.city ?? "")), m.location))?.data ?? null;
	if (!brand) need(serpKey(brandKw(rec.name, String(rec.data.city ?? "")), m.location), "Brand search");

	const site = (u: string | null) => {
		const d = domainOf(u);
		const s = d ? getSnap<SiteSnap>(siteKey(d))?.data : null;
		return s?.ok ? s.facts : null;
	};
	const biz = (p: Place | PlaceDetail | null, self: boolean, key: string, d: number | null): Biz => {
		const website = self ? (String(rec.data.website ?? "") || p?.website || null) : (p?.website ?? null);
		return {
			key,
			name: self ? (p?.name ?? rec.name) : p!.name,
			self,
			distanceKm: d,
			mapsRank: self ? (selfRank >= 0 ? selfRank + 1 : null) : (p?.rank ?? null),
			rating: p?.rating ?? (self ? ((rec.data.googleRating as number) ?? null) : null),
			reviews: p?.reviews ?? (self ? ((rec.data.googleReviews as number) ?? null) : null),
			lowShare: lowShare(p?.histogram),
			histogram: p?.histogram ?? null,
			claimed: p?.claimed ?? null,
			website,
			domain: domainOf(website),
			mapsUrl: p?.mapsUrl ?? null,
			pack: 0,
			top3: 0,
			top10: 0,
			visibility: 0,
			lh: getLighthouse(website),
			site: site(website),
		};
	};
	const self = me || rec ? biz(me, true, "self", 0) : null;
	const rivals = rivalsP.map((x, i) => biz(x.p, false, `r${i}`, x.d));
	const all = self ? [self, ...rivals] : rivals;
	for (const u of deep) if (lighthousePending(u) || (!getLighthouse(u) && process.env.PAGESPEED_API_KEY)) waiting.push(`Speed test ${domainOf(u)}`);

	// Positions per business per search.
	const matchOrg = (b: Biz, s: SerpResult) => (b.domain ? (s.organic.find((o) => o.domain === b.domain)?.position ?? null) : null);
	const matchLoc = (b: Biz, s: SerpResult) => s.local.find((l) => (b.domain && l.domain === b.domain) || norm(l.name) === norm(b.name))?.position ?? null;
	for (const b of all) {
		for (const { s } of serps) {
			if (!s) continue;
			const o = matchOrg(b, s);
			const l = matchLoc(b, s);
			if (l != null) b.pack++;
			if (o != null && o <= 3) b.top3++;
			if (o != null && o <= 10) b.top10++;
			b.visibility += CTR(o) + PACK(l);
		}
	}
	const vmax = Math.max(0.0001, ...all.map((b) => b.visibility));
	for (const b of all) b.visibility = Math.round((b.visibility / vmax) * 100);

	const done = serps.filter((x) => x.s).length;
	const searches: SearchRow[] = serps.map(({ keyword, s }) => {
		if (!s || !self) return { keyword, done: false, organic: null, local: null, packLeader: null, best: null };
		let best: SearchRow["best"] = null;
		for (const r of rivals) {
			const o = matchOrg(r, s);
			const l = matchLoc(r, s);
			const p = l ?? o;
			if (p != null && (!best || p < best.pos)) best = { name: r.name, pos: p };
		}
		return { keyword, done: true, organic: matchOrg(self, s), local: matchLoc(self, s), packLeader: s.local[0]?.name ?? null, best };
	});

	// Scorecard: you, benchmark, rank of N, verdict.
	const rankOf = (vals: { b: Biz; v: number | null }[], lower = false) => {
		const v = vals.filter((x) => x.v != null).sort((a, b) => (lower ? a.v! - b.v! : b.v! - a.v!));
		const i = v.findIndex((x) => x.b.self);
		return { rank: i >= 0 ? i + 1 : null, of: v.length };
	};
	const verdict = (you: number | null, bench: number | null, lower = false, tol = 0): Verdict => {
		if (you == null || bench == null) return "none";
		const d = lower ? bench - you : you - bench;
		return Math.abs(d) <= tol ? "even" : d > 0 ? "ahead" : "behind";
	};
	const metric = (key: string, label: string, icon: string, get: (b: Biz) => number | null, fmt: (v: number) => string, kind: "median" | "leader", opts: { lower?: boolean; tol?: number; note?: string } = {}): Metric => {
		const you = self ? get(self) : null;
		const rv = rivals.map(get);
		const bench = kind === "median" ? median(rv) : (() => {
			const v = rv.filter((x): x is number => x != null);
			return v.length ? (opts.lower ? Math.min(...v) : Math.max(...v)) : null;
		})();
		const { rank, of } = rankOf(all.map((b) => ({ b, v: get(b) })), opts.lower);
		return {
			key,
			label,
			icon,
			you,
			youText: you == null ? "Not found" : fmt(you),
			bench,
			benchText: bench == null ? "–" : fmt(bench),
			benchKind: kind,
			rank,
			of,
			verdict: verdict(you, bench, opts.lower, opts.tol ?? 0),
			lowerIsBetter: opts.lower,
			note: opts.note,
		};
	};
	const n = pack.length;
	const scorecard: Metric[] = done
		? [
				metric("pack", "Map pack", "google", (b) => b.pack, (v) => `${v} of ${n}`, "leader"),
				metric("top3", "Searches in top 3", "google", (b) => b.top3, (v) => `${v} of ${n}`, "leader"),
				metric("top10", "Searches in top 10", "google", (b) => b.top10, (v) => `${v} of ${n}`, "leader"),
			]
		: [];
	scorecard.push(
		metric("rating", "Google rating", "star", (b) => b.rating, (v) => v.toFixed(1), "median", { tol: 0.05 }),
		metric("reviews", "Google reviews", "chat", (b) => b.reviews, (v) => Math.round(v).toLocaleString("en-US"), "median"),
		metric("low", "1-2 star share", "warning", (b) => b.lowShare, (v) => `${v.toFixed(1)}%`, "median", { lower: true, tol: 0.5 }),
		metric("speed", "Mobile speed", "gauge", (b) => b.lh?.performance ?? null, (v) => String(Math.round(v)), "median", { tol: 2, note: "Google Lighthouse, mobile" }),
		metric("seo", "Google SEO score", "magnifier", (b) => b.lh?.seo ?? null, (v) => String(Math.round(v)), "median", { tol: 2 }),
		metric("lcp", "Load time (LCP)", "timer", (b) => b.lh?.lcpMs ?? null, (v) => `${(v / 1000).toFixed(1)} s`, "median", { lower: true, tol: 200 }),
	);

	const tally = (f: (b: Biz) => number) =>
		all
			.map((b) => ({ name: b.name, self: b.self, n: f(b) }))
			.filter((w) => w.n > 0 || w.self)
			.sort((a, b) => b.n - a.n)
			.slice(0, 8);
	const winners = {
		top3: tally((b) => b.top3),
		pack: tally((b) => b.pack),
		speed: all
			.filter((b) => b.lh?.performance != null)
			.map((b) => ({ name: b.name, self: b.self, n: b.lh!.performance! }))
			.sort((a, b) => b.n - a.n)
			.slice(0, 10),
	};

	// Listings: which platforms show up when people search the business by name.
	const listings: Listing[] = platformsFor(m.niche).map((p) => {
		if (p.key === "google") return { key: p.key, name: p.name, found: !!me, url: me?.mapsUrl ?? null };
		const hit = brand?.organic.find((o) => o.domain && p.domains.some((d) => o.domain === d || o.domain!.endsWith(`.${d}`)));
		return { key: p.key, name: p.name, found: !!hit, url: hit?.url ?? null };
	});

	// Head-to-head with the strongest rival nearby.
	let h2h: H2H | null = null;
	if (self && rivals.length) {
		const strength = (b: Biz) => b.visibility * 2 + (b.rating ?? 0) * Math.log10((b.reviews ?? 0) + 1) * 10;
		const r = [...rivals].filter((b) => (b.distanceKm ?? 0) <= 3).sort((a, b) => strength(b) - strength(a))[0] ?? rivals[0];
		const cmp = (label: string, y: number | null, t: number | null, fmt: (v: number) => string, lower = false) => {
			const lead: H2H["rows"][number]["lead"] = y == null || t == null ? "none" : y === t ? "even" : (lower ? y < t : y > t) ? "you" : "them";
			return { label, you: y == null ? "–" : fmt(y), them: t == null ? "–" : fmt(t), lead };
		};
		const rows = [
			cmp("Google rating", self.rating, r.rating, (v) => v.toFixed(1)),
			cmp("Google reviews", self.reviews, r.reviews, (v) => v.toLocaleString("en-US")),
			cmp("1-2 star share", self.lowShare, r.lowShare, (v) => `${v.toFixed(1)}%`, true),
			cmp("Map pack", done ? self.pack : null, done ? r.pack : null, (v) => `${v} of ${n}`),
			cmp("Searches in top 10", done ? self.top10 : null, done ? r.top10 : null, (v) => `${v} of ${n}`),
			cmp("Mobile speed", self.lh?.performance ?? null, r.lh?.performance ?? null, (v) => String(v)),
			cmp("Google SEO score", self.lh?.seo ?? null, r.lh?.seo ?? null, (v) => String(v)),
		];
		h2h = { rival: r, rows, youLead: rows.filter((x) => x.lead === "you").length, theyLead: rows.filter((x) => x.lead === "them").length };
	}

	const sample = me?.sample ?? [];
	const fixes = fixesFor(self, scorecard, searches, listings, sample, m.niche);
	const stamps = [getSnap(selfKey(recordId))?.at, ...serps.map((x) => getSnap(serpKey(x.keyword, m.location))?.at)].filter((x): x is number => !!x);
	return {
		recordId,
		name: self?.name ?? rec.name,
		niche: m.niche,
		area: m.area,
		location: m.location,
		startedAt: m.started_at,
		updatedAt: stamps.length ? Math.max(...stamps) : null,
		pending: waiting.length,
		waiting,
		errors,
		self,
		rivals,
		scorecard,
		searches,
		winners,
		listings,
		h2h,
		fixes,
		reviews: { sample, histogram: self?.histogram ?? null, localLowShare: median(rivals.map((r) => r.lowShare)), replied: sample.filter((s) => s.reply).length, sampled: sample.length },
	};
}

function fixesFor(self: Biz | null, sc: Metric[], searches: SearchRow[], listings: Listing[], sample: ReviewSample[], niche: string): MarketFix[] {
	if (!self) return [];
	const out: MarketFix[] = [];
	const get = (k: string) => sc.find((m) => m.key === k);
	const pack = get("pack");
	if (pack?.verdict === "behind") out.push({ impact: "high", title: "Get into the map pack", detail: `You're in the map pack for ${pack.youText} searches; the local leader is in ${pack.benchText}. The three businesses on the map take most of the calls.`, you: pack.you, target: pack.bench });
	const missing = searches.filter((s) => s.done && s.organic == null && s.local == null);
	if (missing.length) out.push({ impact: "high", title: `Invisible for ${missing.length} of ${searches.length} searches`, detail: `Not in the top 20 or the map pack for ${missing.slice(0, 5).map((s) => `"${s.keyword}"`).join(", ")}${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.` });
	const low = get("low");
	if (low?.verdict === "behind" && low.you != null) out.push({ impact: "high", title: "Too many 1 and 2 star reviews", detail: `${low.youText} of your Google reviews are 1 or 2 stars, against ${low.benchText} for a typical practice nearby. Replying to each one and asking happy patients to review lowers it fastest.`, you: low.you, target: low.bench, lowerIsBetter: true });
	const rev = get("reviews");
	if (rev?.verdict === "behind" && rev.you != null) out.push({ impact: "medium", title: "Fewer reviews than the practices around you", detail: `${rev.youText} Google reviews against a local median of ${rev.benchText}.`, you: rev.you, target: rev.bench });
	if (sample.length >= 3 && sample.filter((s) => s.reply).length / sample.length < 0.5) out.push({ impact: "medium", title: "Reviews left without a reply", detail: `Only ${sample.filter((s) => s.reply).length} of the ${sample.length} reviews Google shows first have a reply from the practice. Replies are visible to everyone comparing you.` });
	if (self.claimed === false) out.push({ impact: "high", title: "Google profile not claimed", detail: "Google shows 'Own this business?' on your profile, so anyone can suggest edits and you can't reply to reviews or post updates." });
	const speed = get("speed");
	if (speed?.verdict === "behind") out.push({ impact: "medium", title: "Slower than nearby sites on phones", detail: `Mobile speed ${speed.youText} against a local median of ${speed.benchText} (Google Lighthouse).`, you: speed.you, target: speed.bench });
	const seo = get("seo");
	if (seo?.verdict === "behind") out.push({ impact: "medium", title: "Google SEO score below rivals", detail: `${seo.youText} against ${seo.benchText} for nearby sites.`, you: seo.you, target: seo.bench });
	const s = self.site;
	if (s) {
		if (!s.hasViewport) out.push({ impact: "high", title: "Website isn't set up for phones", detail: "The page has no mobile viewport, so phones show a shrunken desktop page." });
		if (!s.h1.length) out.push({ impact: "medium", title: "No main heading on the home page", detail: "Google uses the H1 to understand what the page is about." });
		if (s.titleStatus !== "ok") out.push({ impact: "medium", title: "Home page title needs work", detail: `Google shows it in every result. Now: "${s.title ?? "missing"}". It should say what you do and where.` });
		if (!s.schema) out.push({ impact: "low", title: "No business markup", detail: `Structured data tells Google your ${niche} details, hours and rating.` });
		if (s.wordCount < 300) out.push({ impact: "medium", title: "Thin home page", detail: `About ${s.wordCount} words. Pages that explain treatments, prices and your area rank for more searches.` });
	}
	const absent = listings.filter((l) => !l.found && ["nhs", "facebook", "doctify", "trustpilot"].includes(l.key));
	if (absent.length) out.push({ impact: "low", title: `Not showing on ${absent.map((l) => l.name).join(", ")}`, detail: "These didn't come up when we searched your name. Patients check them before booking." });
	const order = { high: 0, medium: 1, low: 2 };
	return out.sort((a, b) => order[a.impact] - order[b.impact]);
}
