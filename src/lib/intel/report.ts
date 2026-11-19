// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import type { Analysis, Competitor } from "./types";

// The client-facing report: one self-contained HTML page built from an analysis. Inter, flat hairline surfaces,
// status as a dot plus words, real numbers only, no em dashes. Prints cleanly to A4.

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const C = { good: "#0ca30c", mid: "#e5a000", bad: "#d03b3b", none: "#b4b4b4", ink: "#171717" };
const tone = (v: number | null, good: number, mid: number) => (v == null ? "none" : v >= good ? "good" : v >= mid ? "mid" : "bad");
const dot = (t: string) => `<i class="d" style="background:${C[t as keyof typeof C]}"></i>`;
const n0 = (v: number | null | undefined) => (v == null ? "–" : Math.round(v).toLocaleString("en-US"));
const pos = (v: number | null | undefined) => (v == null ? `<span class="m">Not found</span>` : `#${v}`);

function bar(v: number | null, color?: string) {
	const w = v == null ? 0 : Math.max(2, Math.min(100, v));
	return `<span class="bar"><span style="width:${w}%;background:${color ?? C[tone(v, 80, 50) as keyof typeof C]}"></span></span>`;
}

function row(c: Competitor) {
	return `<tr class="${c.self ? "me" : ""}">
		<td class="nm">${esc(c.name)}${c.self ? ' <span class="you">You</span>' : ""}</td>
		<td>${c.mapsRank ? `#${c.mapsRank}` : '<span class="m">–</span>'}</td>
		<td>${c.rating != null ? `${c.rating.toFixed(1)}` : "–"}</td>
		<td>${n0(c.reviews)}</td>
		<td>${c.site ? `${dot(tone(c.site.overall, 80, 60))}${c.site.overall}` : '<span class="m">–</span>'}</td>
		<td>${c.site?.speedScore != null ? `${dot(tone(c.site.speedScore, 80, 50))}${c.site.speedScore}` : '<span class="m">–</span>'}</td>
		<td>${c.top10}</td>
		<td>${bar(c.visibility, "#2a78d6")}<span class="v">${c.visibility}</span></td>
	</tr>`;
}

export function buildReport(a: Analysis, opts: { brand?: string | null; now?: Date } = {}): string {
	const now = opts.now ?? new Date();
	const me = a.self!;
	const all = [me, ...a.rivals];
	const date = now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
	const revs = a.rivals.map((r) => r.reviews ?? 0).sort((x, y) => x - y);
	const leaderRev = revs.length ? revs[Math.floor(revs.length / 2)] : 0;
	const avgRating = (() => {
		const v = a.rivals.map((r) => r.rating).filter((x): x is number => x != null);
		return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
	})();
	const avgHealth = (() => {
		const v = a.rivals.map((r) => r.site?.overall).filter((x): x is number => x != null);
		return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null;
	})();
	const kpi = (label: string, value: string, sub: string, t: string) => `<div class="k"><div class="kl">${label}</div><div class="kv">${dot(t)}${value}</div><div class="ks">${sub}</div></div>`;
	const s = me.site;
	const check = (ok: boolean, label: string, detail: string) => `<li>${dot(ok ? "good" : "bad")}<b>${label}</b><span>${detail}</span></li>`;

	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(me.name)}: local search report</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,system-ui,sans-serif;color:${C.ink};background:#f4f4f5;font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased}
.page{max-width:920px;margin:0 auto;padding:40px 24px 64px;display:flex;flex-direction:column;gap:20px}
.card{background:#fff;border:1px solid #e6e6e6;border-radius:14px;padding:28px}
.cover h1{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.2}
.cover p{color:#555;margin-top:8px;font-size:15px}
.meta{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:18px;font-size:13px;color:#777}
.meta b{color:${C.ink};font-weight:600}
h2{font-size:17px;font-weight:600;letter-spacing:-.01em;margin-bottom:4px}
.lead{color:#666;font-size:13.5px;margin-bottom:18px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.k{border:1px solid #ececec;border-radius:12px;padding:16px}
.kl{font-size:12px;color:#777;font-weight:500}
.kv{font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:6px;display:flex;align-items:center;gap:8px}
.ks{font-size:12.5px;color:#666;margin-top:4px}
.d{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none;margin-right:6px;vertical-align:1px}
.kv .d{margin-right:0}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;font-weight:500;color:#777;font-size:12px;padding:8px 10px;border-bottom:1px solid #e6e6e6;white-space:nowrap}
td{padding:11px 10px;border-bottom:1px solid #f0f0f0;white-space:nowrap}
tr:last-child td{border-bottom:0}
tr.me td{background:#f7f8fb;font-weight:600}
td.nm{white-space:normal;min-width:180px}
.you{font-size:11px;font-weight:600;border:1px solid #d6d6d6;border-radius:5px;padding:1px 6px;margin-left:6px;color:#444}
.m{color:#999;font-weight:400}
.bar{display:inline-block;width:80px;height:5px;border-radius:3px;background:#eee;vertical-align:middle;margin-right:8px;overflow:hidden}
.bar span{display:block;height:100%;border-radius:3px}
.v{font-variant-numeric:tabular-nums}
.checks{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:10px 24px}
.checks li{display:grid;grid-template-columns:14px 1fr;column-gap:4px;font-size:13px}
.checks li b{font-weight:600}
.checks li span{grid-column:2;color:#666;font-size:12.5px}
.scores{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 24px;margin-bottom:20px}
.sc{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px}
.sc .bar{width:110px}
.fix{display:grid;grid-template-columns:92px 1fr;gap:14px;padding:14px 0;border-top:1px solid #f0f0f0}
.fix:first-of-type{border-top:0}
.imp{font-size:12px;font-weight:600;display:flex;align-items:center}
.fix b{font-weight:600}
.fix p{color:#555;font-size:13px;margin-top:2px}
.foot{font-size:12px;color:#888;text-align:center}
@media (max-width:720px){.kpis{grid-template-columns:1fr 1fr}.checks,.scores{grid-template-columns:1fr}.card{padding:20px}.tw{overflow-x:auto}}
@media print{body{background:#fff}.page{padding:0}.card{break-inside:avoid;border-color:#ddd}}
</style></head><body><div class="page">

<section class="card cover">
	<h1>${esc(me.name)}</h1>
	<p>How you show up when people in ${esc(a.location.split(",")[0])} search for a ${esc(a.niche.toLowerCase())}, and how you compare with the ${a.rivals.length} practices they see next to you.</p>
	<div class="meta"><span><b>${esc(a.location)}</b></span><span>${date}</span>${me.website ? `<span>${esc(me.domain)}</span>` : ""}${opts.brand ? `<span>Prepared by <b>${esc(opts.brand)}</b></span>` : ""}</div>
</section>

<section class="card">
	<h2>At a glance</h2>
	<p class="lead">Where you stand today against the businesses customers compare you with.</p>
	<div class="kpis">
		${kpi("Google Maps position", me.mapsRank ? `#${me.mapsRank}` : "Not shown", `for "${esc(a.niche)}" in ${esc(a.location.split(",")[0])}`, me.mapsRank ? (me.mapsRank <= 3 ? "good" : me.mapsRank <= 7 ? "mid" : "bad") : "bad")}
		${kpi("Google rating", me.rating != null ? me.rating.toFixed(1) : "–", avgRating != null ? `area average ${avgRating.toFixed(1)}` : "", me.rating == null ? "none" : avgRating == null || me.rating >= avgRating ? "good" : me.rating >= avgRating - 0.3 ? "mid" : "bad")}
		${kpi("Reviews", n0(me.reviews), leaderRev ? `typical rival has ${n0(leaderRev)}` : "", me.reviews == null ? "none" : me.reviews >= leaderRev * 0.8 ? "good" : me.reviews >= leaderRev * 0.4 ? "mid" : "bad")}
		${kpi("Website health", s ? String(s.overall) : "–", avgHealth != null ? `rivals average ${avgHealth}` : "out of 100", s ? tone(s.overall, 80, 60) : "none")}
	</div>
</section>

<section class="card">
	<h2>You and your competitors</h2>
	<p class="lead">Maps position, reviews, website health and how often each one appears in the searches below. Visibility is each business's share of the clicks those searches send out, against the leader.</p>
	<div class="tw"><table>
		<thead><tr><th>Business</th><th>Maps</th><th>Rating</th><th>Reviews</th><th>Site health</th><th>Speed</th><th>Top 10</th><th>Visibility</th></tr></thead>
		<tbody>${all.map(row).join("")}</tbody>
	</table></div>
</section>

<section class="card">
	<h2>The searches that matter</h2>
	<p class="lead">Your position in Google's results and in the map pack (the three businesses on the map) for each search.</p>
	<div class="tw"><table>
		<thead><tr><th>Search</th><th>Your result</th><th>Map pack</th><th>Who's first</th></tr></thead>
		<tbody>${a.rows
			.map((r) => `<tr><td class="nm">${esc(r.keyword)}</td><td>${r.done ? pos(r.pos.self?.organic) : '<span class="m">Pending</span>'}</td><td>${r.done ? pos(r.pos.self?.local) : ""}</td><td>${esc(r.leader ?? "–")}</td></tr>`)
			.join("")}</tbody>
	</table></div>
</section>

${
	s
		? `<section class="card">
	<h2>Your website</h2>
	<p class="lead">${esc(s.url)}</p>
	<div class="scores">
		${(
			[
				["On-page SEO", s.scores.onPage],
				["Technical", s.scores.technical],
				["Content", s.scores.content],
				["Images", s.scores.images],
				["Mobile", s.scores.mobile],
				["Speed", s.speedScore],
			] as [string, number | null][]
		)
			.map(([l, v]) => `<div class="sc"><span>${l}</span><span>${bar(v)}<span class="v">${v ?? "–"}</span></span></div>`)
			.join("")}
	</div>
	<ul class="checks">
		${check(s.titleStatus === "ok", "Page title", s.title ? esc(s.title) : "Missing")}
		${check(s.metaStatus === "ok", "Search description", s.metaDescription ? esc(s.metaDescription.slice(0, 120)) : "Missing")}
		${check(s.h1.length > 0, "Main heading", s.h1[0] ? esc(s.h1[0]) : "No H1 on the page")}
		${check(s.wordCount >= 300, "Content", `${n0(s.wordCount)} words on the home page`)}
		${check(s.hasViewport, "Works on phones", s.hasViewport ? "Mobile viewport set" : "No mobile viewport")}
		${check(s.https, "Secure (HTTPS)", s.https ? "Yes" : "No")}
		${check(s.schema, "Business markup", s.schema ? "Structured data found" : "No structured data")}
		${check(s.hasSitemap, "Sitemap", s.hasSitemap ? "Found" : "Not found")}
		${check(s.imagesMissingAlt <= 3, "Image descriptions", `${s.imagesMissingAlt} of ${s.images} images missing alt text`)}
		${check((s.pageWeightKb ?? 0) < 3000, "Page weight", s.pageWeightKb != null ? `${(s.pageWeightKb / 1024).toFixed(1)} MB, ${s.requests ?? "–"} files` : "Not measured")}
	</ul>
</section>`
		: ""
}

<section class="card">
	<h2>What to fix first</h2>
	<p class="lead">Ranked by how much each one is likely costing you in calls and bookings.</p>
	${a.fixes
		.map(
			(f) =>
				`<div class="fix"><span class="imp">${dot(f.impact === "high" ? "bad" : f.impact === "medium" ? "mid" : "none")}${f.impact === "high" ? "High" : f.impact === "medium" ? "Medium" : "Low"}</span><div><b>${esc(f.title)}</b><p>${esc(f.detail)}</p></div></div>`,
		)
		.join("") || '<p class="lead">Nothing urgent. You are ahead on every measure we checked.</p>'}
</section>

<p class="foot">Data collected from Google Maps, Google Search and your website on ${date}. Positions vary by device and exact location.</p>
</div></body></html>`;
}
