// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Fills the CRM with leads for a set of niches through Outscraper (no browser), checks each site's home page,
// and writes the numbers used to compare niches to data/niche-stats.json.
// Niches live in intel/niches.json (copy intel/niches.example.json): for each, the Maps searches to run
// ([keyword, location, region code]) and a regex of chains and big brands to skip.
//   node intel/niches.mjs                 all niches
//   node intel/niches.mjs "Plumbers"      one niche
//   DRY=1 node intel/niches.mjs "Plumbers" search and print only, nothing saved
import fs from "node:fs";
import { env, need, tool } from "./env.mjs";

need("OUTSCRAPER_API_KEY", "API_TOKEN");
fs.mkdirSync("data", { recursive: true });
const PER_NICHE = 20;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const file = fs.existsSync("intel/niches.json") ? "intel/niches.json" : "intel/niches.example.json";
const NICHES = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(file, "utf8"))).map(([k, v]) => [k, { queries: v.queries, chain: new RegExp(v.chain || "(?!)", "i") }]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function http(url, init, tries = 5) {
	for (let a = 0; ; a++) {
		try {
			return await fetch(url, init);
		} catch (e) {
			if (a >= tries - 1) throw e;
			await sleep(6000);
		}
	}
}
const domainOf = (u) => {
	try {
		return new URL(/^https?:/.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\d*\./, "");
	} catch {
		return null;
	}
};
const cleanUrl = (u) => {
	try {
		const x = new URL(u);
		for (const k of [...x.searchParams.keys()]) if (/^(utm_|gclid|fbclid)/i.test(k)) x.searchParams.delete(k);
		return x.toString();
	} catch {
		return u;
	}
};
const SOCIAL = /facebook\.|instagram\.|linkedin\.|yelp\.|tripadvisor\.|booking\.com|airbnb\.|pitchup\.|hipcamp\.|campendium\.|wix\.com\/?$|sites\.google|linktr\.ee/i;

async function search(keyword, location, region) {
	const p = new URLSearchParams({ query: `${keyword}, ${location}`, limit: "40", language: "en", region, async: "false", dropDuplicates: "true" });
	const r = await http(`https://api.app.outscraper.com/maps/search-v3?${p}`, { headers: { "X-API-KEY": env.OUTSCRAPER_API_KEY }, signal: AbortSignal.timeout(280000) });
	if (!r.ok) throw new Error(`Outscraper ${r.status}: ${(await r.text()).slice(0, 200)}`);
	const j = await r.json();
	return (j.data ?? []).flat().map((x, i) => ({ ...x, _rank: i + 1, _kw: keyword, _loc: location }));
}

/** The home page as a visitor gets it: phone setup, age and basics. Null when the site can't be read reliably. */
async function siteCheck(url) {
	try {
		const t0 = Date.now();
		const r = await http(url, { headers: { "user-agent": UA, accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(20000) }, 2);
		if (!r.ok) return { error: r.status };
		const raw = await r.text();
		if (/checking your browser|just a moment|captcha|access denied|attention required/i.test(raw.slice(0, 3000)) || raw.length < 400) return { error: "blocked" };
		const html = raw.replace(/<!--[\s\S]*?-->/g, "");
		const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ");
		const years = [...text.matchAll(/(?:©|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
		return {
			finalUrl: r.url,
			https: r.url.startsWith("https://"),
			viewport: /<meta[^>]+name=["']?viewport/i.test(html),
			title: (html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "").trim().slice(0, 120),
			h1: /<h1[\s>]/i.test(html),
			schema: /application\/ld\+json/i.test(html),
			meta: /<meta[^>]+name=["']description/i.test(html),
			words: text.split(" ").length,
			copyright: years.length ? Math.max(...years) : null,
			generator: html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i)?.[1]?.slice(0, 40) ?? null,
			booking: /book (now|online)|online booking|reserve (now|online)|get a quote|request a quote|quote request|enquire|track (a )?shipment|availability/i.test(text),
			ms: Date.now() - t0,
		};
	} catch {
		return { error: "unreachable" };
	}
}

const only = process.argv[2];
const stats = {};
for (const [niche, cfg] of Object.entries(NICHES)) {
	if (only && only !== niche) continue;
	console.log(`\n=== ${niche}`);
	const pools = [];
	for (const [kw, loc, region] of cfg.queries) {
		const res = await search(kw, loc, region);
		console.log(`  ${kw}, ${loc}: ${res.length}`);
		pools.push(res);
	}
	const all = pools.flat();
	const seen = new Set();
	const usable = pools.map((pool) =>
		pool.filter((x) => {
			const site = x.site || x.website;
			const d = site ? domainOf(site) : null;
			if (!d || SOCIAL.test(d) || seen.has(d)) return false;
			if (cfg.chain.test(x.name || "") || cfg.chain.test(d)) return false;
			if (x.business_status && x.business_status !== "OPERATIONAL") return false;
			// Mid-level: a real, reviewed business that isn't already dominating.
			if (x.rating != null && x.rating < 3.5) return false;
			if ((x.reviews ?? 0) > 400) return false;
			seen.add(d);
			return true;
		}),
	);
	// Take evenly across the regions.
	const picked = [];
	for (let i = 0; picked.length < PER_NICHE && usable.some((u) => u[i]); i++) for (const u of usable) if (u[i] && picked.length < PER_NICHE) picked.push(u[i]);

	const checks = [];
	for (let i = 0; i < picked.length; i += 6) checks.push(...(await Promise.all(picked.slice(i, i + 6).map((x) => siteCheck(cleanUrl(x.site || x.website))))));

	const ids = [];
	for (const [i, x] of picked.entries()) {
		const c = checks[i];
		const site = cleanUrl(x.site || x.website);
		const city = x.city || x._loc.split(",")[0];
		const country = x._loc.split(",").pop().trim();
		const findings = [];
		if (c && !c.error) {
			if (!c.viewport) findings.push({ text: "The site has no mobile viewport, so phones get a shrunken desktop page.", source: site });
			if (!c.https) findings.push({ text: "The site isn't on HTTPS, so browsers mark it as not secure.", source: site });
			if (c.copyright && c.copyright <= new Date().getFullYear() - 3) findings.push({ text: `The footer copyright says ${c.copyright}, so the site looks unmaintained.`, source: site });
			if (!c.h1) findings.push({ text: "The home page has no main heading (H1).", source: site });
			if (c.words < 200) findings.push({ text: `Thin home page, about ${c.words} words.`, source: site });
			if (!c.booking) findings.push({ text: "No online booking, quote or enquiry prompt found on the home page.", source: site });
		}
		if (process.env.DRY) {
			console.log(`   ${x.name} | ${x.rating}/${x.reviews} | ${domainOf(site)} | ${city} ${country} | ${c?.error ? `site ${c.error}` : findings.map((f) => f.text.split(/[,.:]/)[0]).join("; ")}`);
			continue;
		}
		const r = await tool("crm_save", {
			module: "leads",
			fields: {
				company: x.name,
				industry: niche,
				website: site,
				phone: x.phone || null,
				google: x.location_link || null,
				googleRating: x.rating ?? null,
				googleReviews: x.reviews ?? null,
				source: "Google Maps",
				status: "New",
				city,
				country,
				description: [x.type || x.category, x.full_address].filter(Boolean).join(" · ").slice(0, 400),
			},
			notes: [`Found on Google Maps: #${x._rank} for "${x._kw}" in ${x._loc}.`],
			...(findings.length ? { findings } : {}),
		});
		ids.push(r.created?.id);
	}
	const ok = checks.filter((c) => c && !c.error);
	const pct = (f) => (ok.length ? Math.round((ok.filter(f).length / ok.length) * 100) : null);
	const revs = picked.map((x) => x.reviews ?? 0).sort((a, b) => a - b);
	const yr = new Date().getFullYear();
	stats[niche] = {
		ids,
		found: all.length,
		noWebsite: Math.round((all.filter((x) => !(x.site || x.website)).length / Math.max(1, all.length)) * 100),
		chainsOrBig: all.filter((x) => cfg.chain.test(x.name || "")).length,
		usable: usable.flat().length,
		picked: picked.length,
		medianReviews: revs[Math.floor(revs.length / 2)] ?? 0,
		avgRating: +(picked.filter((x) => x.rating).reduce((a, x) => a + x.rating, 0) / Math.max(1, picked.filter((x) => x.rating).length)).toFixed(2),
		sitesRead: ok.length,
		noViewport: pct((c) => !c.viewport),
		noHttps: pct((c) => !c.https),
		oldCopyright: pct((c) => c.copyright && c.copyright <= yr - 3),
		noH1: pct((c) => !c.h1),
		noSchema: pct((c) => !c.schema),
		noMeta: pct((c) => !c.meta),
		thin: pct((c) => c.words < 300),
		noCta: pct((c) => !c.booking),
	};
	console.log(JSON.stringify(stats[niche]));
	if (!process.env.DRY) fs.writeFileSync("data/niche-stats.json", JSON.stringify({ ...(fs.existsSync("data/niche-stats.json") ? JSON.parse(fs.readFileSync("data/niche-stats.json", "utf8")) : {}), [niche]: stats[niche] }, null, 1));
}
