// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Google Maps and Google search through a real Chrome window (persistent profile, so a captcha or consent answered
// once stays answered). Headed browser, human pacing, pause on a captcha
// so you can solve it in the window.
import path from "node:path";
import { createRequire } from "node:module";
import { CHROME } from "./env.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TWO_PART = new Set(["co.uk", "org.uk", "ac.uk", "gov.uk", "me.uk", "ltd.uk", "plc.uk", "net.uk", "gov.au", "edu.au", "org.au", "com.au", "net.au", "co.nz", "com.mx", "co.jp", "com.br", "co.za", "co.in", "com.sa", "com.eg", "com.tr"]);
export function domainOf(u) {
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

// Country -> Google gl code, from the last part of "City, Country".
const GL = { uk: "gb", "united kingdom": "gb", england: "gb", scotland: "gb", wales: "gb", australia: "au", canada: "ca", usa: "us", us: "us", "united states": "us", uae: "ae", "united arab emirates": "ae", "saudi arabia": "sa", saudi: "sa", ireland: "ie", "new zealand": "nz", nz: "nz", egypt: "eg", germany: "de", france: "fr", spain: "es", italy: "it", netherlands: "nl", "south africa": "za", india: "in", singapore: "sg", qatar: "qa", kuwait: "kw" };
export const glOf = (location) => GL[location.split(",").pop().trim().toLowerCase()] ?? "us";

let ctx = null;
export async function browser() {
	if (ctx) return ctx;
	ctx = await chromium.launchPersistentContext(path.resolve("data/intel-browser"), {
		executablePath: CHROME,
		headless: false,
		viewport: { width: 1280, height: 900 },
		locale: "en-US",
		args: ["--lang=en-US", "--disable-blink-features=AutomationControlled"],
	});
	// If the window gets closed, the next job opens a new one instead of failing.
	ctx.on("close", () => {
		ctx = null;
	});
	return ctx;
}
export async function closeBrowser() {
	await ctx?.close().catch(() => {});
	ctx = null;
}
async function page() {
	const c = await browser();
	return c.pages()[0] || (await c.newPage());
}

async function consent(p) {
	if (!/consent\.google\./.test(p.url())) return;
	const btn = p.getByRole("button", { name: /reject all|accept all/i }).first();
	await btn.click({ timeout: 8000 }).catch(() => {});
	await p.waitForLoadState("domcontentloaded").catch(() => {});
	await sleep(1500);
}

async function blocked(p) {
	if (/\/sorry\//.test(p.url())) return true;
	return p.evaluate(() => !!document.querySelector('#captcha-form, form[action*="sorry"], iframe[src*="recaptcha"]') || /unusual traffic from your computer network/i.test(document.body?.innerText || "")).catch(() => false);
}
async function waitOutCaptcha(p) {
	console.log("\n  >>> Google is showing a captcha. Solve it in the Chrome window; waiting up to 3 minutes.\n");
	const until = Date.now() + 3 * 60e3;
	while (Date.now() < until) {
		await sleep(5000);
		if (!(await blocked(p))) {
			await sleep(2000);
			return;
		}
	}
	throw new Error("captcha not solved within 3 minutes");
}

// ---------- Maps ----------

/** Google Maps search: the businesses listed for a query in a place, in order, with rating, reviews, site, phone. */
export async function maps({ query, location, limit = 20, at = null }) {
	const p = await page();
	// at = { lat, lng }: search around the business itself, so rivals are its real neighbours.
	const url = at ? `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${at.lat},${at.lng},14z?hl=en` : `https://www.google.com/maps/search/${encodeURIComponent(`${query} in ${location}`)}?hl=en`;
	await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
	await consent(p);
	if (await blocked(p)) await waitOutCaptcha(p);
	const feed = p.locator('div[role="feed"]');
	const single = await feed.waitFor({ timeout: 15000 }).then(() => false).catch(() => true);
	if (single) {
		// One exact match opens the place itself.
		const one = await p.evaluate(placeFromPanel, null).catch(() => null);
		return { query, location, places: one ? [{ rank: 1, ...one }] : [] };
	}
	for (let i = 0; i < 25; i++) {
		const n = await p.locator('div[role="feed"] a.hfpxzc').count();
		if (n >= limit + 3) break;
		const end = await p.evaluate(() => /reached the end of the list/i.test(document.querySelector('div[role="feed"]')?.innerText || ""));
		if (end) break;
		await feed.evaluate((el) => el.scrollBy(0, 2500));
		await sleep(1200 + Math.random() * 800);
	}
	const seen = new Set();
	const all = (await p.evaluate(readFeed)).filter((x) => {
		const k = `${x.name}|${(x.address || "").slice(0, 12)}`;
		if (x.sponsored) return true;
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	});
	const raw = all.slice(0, limit + all.slice(0, limit).filter((x) => x.sponsored).length);
	// The list cards carry no website or phone: open each place's panel for those (and the full address).
	const links = p.locator('div[role="feed"] a.hfpxzc');
	for (let i = 0; i < raw.length; i++) {
		try {
			await links.nth(i).click({ timeout: 8000 });
			await p.waitForFunction((n) => [...document.querySelectorAll("h1")].some((h) => h.innerText.trim() === n), raw[i].name, { timeout: 8000 });
			await sleep(700 + Math.random() * 600);
			const d = await p.evaluate(placeFromPanel, raw[i].name);
			if (d) raw[i] = { ...raw[i], website: d.website ?? raw[i].website, phone: d.phone ?? raw[i].phone, address: d.address ?? raw[i].address, category: raw[i].category ?? d.category, histogram: d.histogram, claimed: d.claimed };
		} catch {}
	}
	// Ads are kept (flagged) but don't take a rank; tracking parameters come off the websites.
	const clean = (u) => {
		if (!u) return null;
		try {
			const x = new URL(u);
			for (const k of [...x.searchParams.keys()]) if (/^(utm_|gclid|fbclid)/i.test(k)) x.searchParams.delete(k);
			return x.toString();
		} catch {
			return u;
		}
	};
	let rank = 0;
	return { query, location, ...(at ? { at } : {}), places: raw.map((x) => ({ rank: x.sponsored ? 0 : ++rank, ...x, ...coordsOf(x.mapsUrl), website: clean(x.website) })) };
}

/** Maps place links carry the coordinates: ...!3d53.44!4d-2.19... */
export function coordsOf(u) {
	const m = String(u || "").match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || String(u || "").match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
	return m ? { lat: Number(m[1]), lng: Number(m[2]) } : {};
}

/** One place in depth: everything on its panel plus the reviews Google shows signed out (about 5). */
export async function place({ mapsUrl, query }) {
	const p = await page();
	await p.goto(mapsUrl ? `${mapsUrl.split("?")[0]}?hl=en` : `https://www.google.com/maps/search/${encodeURIComponent(query)}?hl=en`, { waitUntil: "domcontentloaded", timeout: 60000 });
	await consent(p);
	if (await blocked(p)) await waitOutCaptcha(p);
	await p.locator("h1").last().waitFor({ timeout: 15000 }).catch(() => {});
	await sleep(1500);
	const d = await p.evaluate(placeFromPanel, null);
	if (!d) throw new Error("place page not found");
	let sample = [];
	try {
		await p.locator('button[role="tab"][aria-label^="Reviews"]').first().click({ timeout: 8000 });
		await sleep(2500);
		sample = await p.evaluate(() =>
			[...document.querySelectorAll("div.jftiEf[data-review-id]")].slice(0, 10).map((r) => ({
				stars: Number((r.querySelector('span[role="img"][aria-label*="star" i]')?.getAttribute("aria-label") || "").match(/\d/)?.[0]) || null,
				when: r.querySelector(".rsqaWe")?.innerText || null,
				text: (r.querySelector(".wiI7pd")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 600),
				reply: /Response from the owner/i.test(r.innerText),
			})),
		);
	} catch {}
	return { ...d, ...coordsOf(d.mapsUrl), ...coordsOf(p.url()), sample };
}

// Runs in the page: every result card in the list.
function readFeed() {
	const num = (s) => (s == null ? null : Number(String(s).replace(/[^\d.]/g, "")) || null);
	const out = [];
	for (const a of document.querySelectorAll('div[role="feed"] a.hfpxzc')) {
		const card = a.closest('div[role="feed"] > div') || a.closest(".Nv2PK") || a.parentElement;
		const text = card?.innerText || "";
		const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
		const star = card?.querySelector('span[role="img"][aria-label*="star" i]')?.getAttribute("aria-label") || "";
		const m = star.match(/([\d.]+)\s*stars?\s*([\d,]+)?/i);
		let rating = m ? num(m[1]) : null;
		let reviews = m && m[2] ? num(m[2]) : null;
		if (rating == null) {
			const l = lines.find((x) => /^\d\.\d\s*\(/.test(x));
			if (l) {
				rating = num(l.split("(")[0]);
				reviews = num(l.split("(")[1]);
			}
		}
		const website = [...(card?.querySelectorAll("a[href]") || [])].map((x) => x).find((x) => x.getAttribute("data-value") === "Website" || /website/i.test(x.getAttribute("aria-label") || ""))?.href || null;
		const info = lines.filter((x) => x.includes("·"));
		const first = (info[0] || "").split("·").map((s) => s.trim()).filter(Boolean);
		const category = first[0] && !/^\d/.test(first[0]) ? first[0] : null;
		const address = first.length > 1 ? first[first.length - 1].replace(/^\W+/, "") : null;
		const phone = (text.match(/(\+?\d[\d ()-]{7,}\d)/) || [])[1] || null;
		out.push({
			name: a.getAttribute("aria-label") || lines[0] || "",
			rating,
			reviews,
			category,
			address: address && !/open|close/i.test(address) ? address : null,
			phone,
			website,
			mapsUrl: a.href || null,
			sponsored: /\bSponsored\b/.test(text),
		});
	}
	return out;
}

function placeFromPanel(want) {
	const num = (s) => (s == null ? null : Number(String(s).replace(/[^\d.]/g, "")) || null);
	const hs = [...document.querySelectorAll("h1")].map((h) => h.innerText.trim()).filter((t) => t && t !== "Results" && !/^Sponsored/.test(t));
	const name = want && hs.includes(want) ? want : hs[hs.length - 1];
	if (!name) return null;
	const star = document.querySelector('div.F7nice span[aria-hidden="true"]')?.innerText;
	const rev = document.querySelector('div.F7nice span[aria-label*="review" i]')?.getAttribute("aria-label");
	return {
		name,
		rating: num(star),
		reviews: num(rev),
		category: document.querySelector("button.DkEaL")?.innerText?.trim() || null,
		address: (document.querySelector('button[data-item-id="address"]')?.getAttribute("aria-label") || "").replace(/^Address:\s*/i, "").trim() || null,
		phone: (document.querySelector('button[data-item-id^="phone"]')?.getAttribute("aria-label") || "").replace(/^Phone:\s*/i, "").trim() || null,
		website: document.querySelector('a[data-item-id="authority"]')?.href || null,
		mapsUrl: location.href,
		sponsored: false,
		// Star mix from the review summary: "5 stars, 244 reviews" ... "1 stars, 48 reviews".
		histogram: (() => {
			const h = [0, 0, 0, 0, 0];
			let any = false;
			for (const tr of document.querySelectorAll('tr[aria-label*="star" i]')) {
				const m = (tr.getAttribute("aria-label") || "").match(/(\d)\s*stars?,\s*([\d,]+)/i);
				if (m) {
					h[5 - Number(m[1])] = Number(m[2].replace(/,/g, ""));
					any = true;
				}
			}
			return any ? h : null;
		})(),
		claimed: !/own this business\?|claim this business/i.test(document.querySelector('div[role="main"]')?.innerText || document.body.innerText),
	};
}

// ---------- Search ----------

function extract() {
	const SKIP = ["#tads", "#tadsb", "#bottomads", "[data-text-ad]", ".related-question-pair", '[jsname="yEVEwb"]', "g-scrolling-carousel", "video-voyager", "[data-vid]", "inline-video", ".cu-container", '[jscontroller="AtSb"]'].join(",");
	const organic = [];
	for (const h3 of document.querySelectorAll("#rso h3")) {
		const a = h3.closest("a[href]");
		if (!a || h3.closest(SKIP)) continue;
		const cite = (a.querySelector("cite") || a.parentElement?.querySelector("cite"))?.innerText?.trim() || "";
		organic.push({ href: a.href, title: h3.innerText.trim(), cite: cite.split(/\s*›/)[0].trim() || null });
	}
	const local = [];
	for (const row of document.querySelectorAll('#rcnt [jscontroller="AtSb"], #rcnt .VkpGBb')) {
		if (row.closest("#rhs")) continue;
		const name = row.querySelector('.dbg0pd[role="heading"], .dbg0pd, [role="heading"] .OSrXXb, [role="heading"]')?.innerText?.trim();
		if (!name || local.some((l) => l.name === name)) continue;
		let site = null;
		for (const a of row.querySelectorAll("a[href]")) {
			try {
				if (/website/i.test(`${a.innerText} ${a.getAttribute("aria-label") || ""}`) && /^https?:/.test(a.href) && !/google\./.test(new URL(a.href).hostname)) {
					site = a.href;
					break;
				}
			} catch {}
		}
		local.push({ name, url: site });
	}
	return { organic, local };
}

const realUrl = (href) => {
	try {
		const u = new URL(href);
		if (!/(^|\.)google\./.test(u.hostname)) return href;
		const q = u.searchParams.get("q") || u.searchParams.get("url");
		return /^https?:/.test(q || "") ? q : null;
	} catch {
		return null;
	}
};

/** Google search for a keyword as seen from a place: organic top 20 and the local 3-pack. */
export async function serp({ keyword, location, pages = 2 }) {
	const p = await page();
	const gl = glOf(location);
	const organic = [];
	let local = [];
	for (let i = 0; i < pages; i++) {
		if (i) await sleep(8000 + Math.random() * 8000);
		const url = `https://www.google.com/search?q=${encodeURIComponent(keyword)}&hl=en&gl=${gl}&pws=0&near=${encodeURIComponent(location)}${i ? `&start=${i * 10}` : ""}`;
		await p.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
		await consent(p);
		await sleep(1500 + Math.random() * 1000);
		if (await blocked(p)) {
			await waitOutCaptcha(p);
			if (!/[?&]q=/.test(p.url())) await p.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
			await sleep(2000);
		}
		// A hard block is not an empty result: fail the job so nothing false gets saved.
		const head = `${await p.title().catch(() => "")} ${await p.evaluate(() => document.body?.innerText?.slice(0, 200) || "").catch(() => "")}`;
		if (/Error 403|403\. That.s an error|does not have permission/i.test(head)) throw new Error("blocked: Google returned 403 for this IP, try again later");
		await p.locator("#rso, #search").first().waitFor({ timeout: 15000 }).catch(() => {});
		const r = await p.evaluate(extract);
		if (!i) local = r.local.slice(0, 3).map((l, k) => ({ position: k + 1, name: l.name, url: l.url, domain: domainOf(l.url) }));
		const before = organic.length;
		for (const o of r.organic) {
			// LinkedIn lookups need the real profile link: follow Google's redirect (one no-follow request).
			let u = realUrl(o.href);
			if (!u && /^site:linkedin/.test(keyword)) {
				try {
					const res = await p.context().request.get(o.href, { maxRedirects: 0, failOnStatusCode: false, timeout: 15000 });
					const loc = res.headers()["location"];
					if (loc && /^https?:/.test(loc)) u = loc;
				} catch {}
				await sleep(300 + Math.random() * 400);
			}
			const d = domainOf(u) || domainOf(o.cite);
			if (!d || /(^|\.)google\./.test(d) || organic.some((x) => x.url && x.url === u)) continue;
			organic.push({ position: organic.length + 1, title: o.title, url: u, domain: d });
		}
		if (organic.length === before) break;
	}
	return { keyword, location, organic: organic.slice(0, pages * 10), local };
}
