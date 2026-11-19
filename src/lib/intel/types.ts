// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Intel shapes shared by server, screens, worker results and MCP.

/** One business from a Google Maps search. */
export type Place = {
	rank: number;
	name: string;
	rating: number | null;
	reviews: number | null;
	category: string | null;
	address: string | null;
	phone: string | null;
	website: string | null;
	mapsUrl: string | null;
	sponsored?: boolean;
	lat?: number;
	lng?: number;
	/** review counts by stars, [5, 4, 3, 2, 1] */
	histogram?: number[] | null;
	claimed?: boolean;
};
export type ReviewSample = { stars: number | null; when: string | null; text: string; reply: boolean };
export type PlaceDetail = Place & { sample: ReviewSample[] };
export type MapsResult = { query: string; location: string; places: Place[] };

export type SerpRow = { position: number; title: string; url: string | null; domain: string | null };
export type SerpLocal = { position: number; name: string; url: string | null; domain: string | null };
export type SerpResult = { keyword: string; location: string; organic: SerpRow[]; local: SerpLocal[] };

/** The parts of a site audit the comparison and report use. */
export type SiteFacts = {
	url: string;
	overall: number;
	scores: { onPage: number; technical: number; content: number; images: number; mobile: number; pagespeed: number };
	title: string | null;
	titleStatus: string;
	metaDescription: string | null;
	metaStatus: string;
	h1: string[];
	wordCount: number;
	imagesMissingAlt: number;
	images: number;
	hasSitemap: boolean;
	hasViewport: boolean;
	https: boolean;
	responseTimeMs: number;
	pageWeightKb: number | null;
	requests: number | null;
	speedScore: number | null;
	internalLinks: number;
	topKeywords: string[];
	schema: boolean;
};
export type SiteSnap = { ok: true; facts: SiteFacts } | { ok: false; error: string; url: string };

export type JobKind = "maps" | "serp" | "place";
export type JobStatus = "queued" | "running" | "done" | "error";
export type Job = { id: number; kind: JobKind; input: Record<string, unknown>; snapKey: string; status: JobStatus; error: string | null; createdAt: number; startedAt: number | null; finishedAt: number | null };

/** A Maps search as the Find screen lists it. */
export type Search = { key: string; query: string; location: string; at: number | null; status: JobStatus | "cached"; error: string | null; places: Place[] };

export type Competitor = {
	key: string;
	name: string;
	self: boolean;
	website: string | null;
	domain: string | null;
	mapsRank: number | null;
	rating: number | null;
	reviews: number | null;
	category: string | null;
	site: SiteFacts | null;
	siteError: string | null;
	/** Share of expected clicks across the tracked keywords (organic + map pack), 0..100 relative to the leader. */
	visibility: number;
	top10: number;
	inPack: number;
};
export type KeywordRow = {
	keyword: string;
	done: boolean;
	/** organic / map pack position per competitor key */
	pos: Record<string, { organic: number | null; local: number | null }>;
	leader: string | null;
};
export type Fix = { impact: "high" | "medium" | "low"; title: string; detail: string };
export type Analysis = {
	recordId: number;
	niche: string;
	location: string;
	keywords: string[];
	startedAt: number;
	pending: number;
	errors: string[];
	self: Competitor | null;
	rivals: Competitor[];
	rows: KeywordRow[];
	fixes: Fix[];
	updatedAt: number | null;
};

const TWO_PART = new Set(["co.uk", "org.uk", "ac.uk", "gov.uk", "me.uk", "ltd.uk", "plc.uk", "net.uk", "gov.au", "edu.au", "org.au", "com.au", "net.au", "co.nz", "com.mx", "co.jp", "com.br", "co.za", "co.in", "com.sa", "com.eg", "com.tr"]);
export function domainOf(u: string | null | undefined): string | null {
	if (!u) return null;
	try {
		const h = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\d*\./, "");
		const p = h.split(".");
		if (p.length <= 2) return h;
		return TWO_PART.has(p.slice(-2).join(".")) ? p.slice(-3).join(".") : p.slice(-2).join(".");
	} catch {
		return null;
	}
}

export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export const mapsKey = (query: string, location: string) => `maps:${norm(query)}|${norm(location)}`;
export const serpKey = (keyword: string, location: string) => `serp:${norm(keyword)}|${norm(location)}`;
export const siteKey = (domain: string) => `site:${domain}`;

/** Expected click share by position (organic), the usual CTR curve. */
export const CTR = (p: number | null) => {
	if (p == null || p < 1) return 0;
	const top = [0, 0.28, 0.15, 0.11, 0.08, 0.07, 0.05, 0.04, 0.03, 0.03, 0.025][p];
	if (top != null) return top;
	return p <= 20 ? 0.01 : 0;
};
/** Map pack positions take a big share of local clicks. */
export const PACK = (p: number | null) => (p == null ? 0 : ([0, 0.18, 0.12, 0.09][p] ?? 0));

/** One spelling per niche, however it was searched for ("estate agents", "real estate agency" -> Real estate). */
export function canonicalNiche(s: string): string {
	const t = s.trim();
	if (/real estate|estate agent|realtor|realty|letting|property manage/i.test(t)) return "Real estate";
	if (/dent/i.test(t)) return "Dentist";
	return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Mid-level businesses: established but not winning locally, the ones that need and can pay for help. Bands differ by
 * niche (real estate ratings run high). Chains and franchises are excluded: no local owner to sell to. */
export type MidBand = { minRating: number; maxRating: number; minReviews: number; maxReviews: number; minRank: number };
const BANDS: { test: RegExp; band: MidBand }[] = [
	{ test: /real estate|estate agent|realtor|realty|property|letting/i, band: { minRating: 3.8, maxRating: 4.8, minReviews: 15, maxReviews: 300, minRank: 4 } },
];
export const MID: MidBand = { minRating: 4.0, maxRating: 4.7, minReviews: 25, maxReviews: 350, minRank: 4 };
export const midBand = (niche?: string | null): MidBand => BANDS.find((b) => niche && b.test.test(niche))?.band ?? MID;

const CHAIN = new RegExp(
	[
		// dental (kept for old searches)
		"bupa", "mydentist", "my dentist", "portman", "rodericks", "dental partners", "clyde munro", "pacific smiles", "dentalcorp", "aspen dental", "portal\\.dental",
		// real estate franchises and national brands
		"re/max", "remax", "century 21", "keller williams", "coldwell banker", "sotheby", "berkshire hathaway", "exp realty", "compass", "redfin", "douglas elliman", "engel & v", "engel and v",
		"royal lepage", "sutton group", "realty executives", "ray white", "lj hooker", "harcourts", "mcgrath", "belle property", "first national", "raine & horne", "raine and horne", "prd ",
		"professionals real estate", "elders real estate", "laing\\+simmons", "purplebricks", "foxtons", "connells", "your move", "reeds rains", "savills", "knight frank", "hamptons",
		"barnard marcus", "chestertons", "strutt & parker", "bairstow eves", "haart", "leaders", "northwood", "martin & co", "belvoir", "hunters", "winkworth", "jll", "cbre", "colliers", "zoopla", "rightmove", "openrent", "yopa", "strike",
	].join("|"),
	"i",
);
export const isChain = (p: Place) => CHAIN.test(p.name) || CHAIN.test(p.website ?? "");

export const isMid = (p: Place, niche?: string | null) => {
	const b = midBand(niche);
	return !p.sponsored && !!p.website && !isChain(p) && p.rating != null && p.rating >= b.minRating && p.rating <= b.maxRating && p.reviews != null && p.reviews >= b.minReviews && p.reviews <= b.maxReviews && p.rank >= b.minRank;
};
