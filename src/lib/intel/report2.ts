// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import type { Biz, Market, Metric } from "./market";

// The market report (v2): one business against its market, as a self-contained page. Every number sits next to
// its local benchmark, its rank out of everyone measured, and a verdict.

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const C = { us: "#2563eb", ahead: "#dc2626", rival: "#a3a3a3", good: "#16a34a", bad: "#dc2626", mid: "#d97706", none: "#a3a3a3", ink: "#0a0a0a", line: "#e5e5e5" };
const dot = (c: string) => `<i class="d" style="background:${c}"></i>`;
const vd = (v: Metric["verdict"]) => (v === "ahead" ? `${dot(C.good)}Ahead` : v === "behind" ? `${dot(C.bad)}Behind` : v === "even" ? `${dot(C.none)}Even` : `<span class="m">–</span>`);
const n0 = (v: number | null | undefined) => (v == null ? "–" : Math.round(v).toLocaleString("en-US"));
const fav = (d: string) => `<img class="fav" src="https://www.google.com/s2/favicons?domain=${d}&sz=32" alt="">`;
const ICON: Record<string, string> = {
	google: fav("google.com"),
	star: fav("google.com"),
	chat: fav("google.com"),
	warning: fav("google.com"),
	gauge: fav("pagespeed.web.dev"),
	magnifier: fav("pagespeed.web.dev"),
	timer: fav("pagespeed.web.dev"),
};

function bars(rows: { name: string; self: boolean; n: number }[], max?: number, fmt = (v: number) => String(v)) {
	const m = max ?? Math.max(1, ...rows.map((r) => r.n));
	return rows
		.map((r) => `<div class="wb ${r.self ? "us" : ""}"><span class="wn">${dot(r.self ? C.us : C.rival)}${esc(r.name)}</span><span class="wt"><span style="width:${Math.max(2, (r.n / m) * 100)}%;background:${r.self ? C.us : "#c7c7c7"}"></span></span><b>${fmt(r.n)}</b></div>`)
		.join("");
}

/** Rating against review count: where the business sits among its neighbours. */
function quadrant(self: Biz | null, rivals: Biz[]) {
	const pts = [...rivals, ...(self ? [self] : [])].filter((b) => b.rating != null && b.reviews != null);
	if (pts.length < 3) return "";
	const W = 560, H = 360, P = { l: 44, r: 16, t: 16, b: 40 };
	const xs = pts.map((b) => Math.log10((b.reviews ?? 0) + 1));
	const xmin = 0, xmax = Math.max(...xs) * 1.05;
	const ymin = Math.max(1, Math.floor(Math.min(...pts.map((b) => b.rating!)) * 2) / 2 - 0.25), ymax = 5.05;
	const X = (v: number) => P.l + ((Math.log10(v + 1) - xmin) / (xmax - xmin)) * (W - P.l - P.r);
	const Y = (v: number) => P.t + ((ymax - v) / (ymax - ymin)) * (H - P.t - P.b);
	const med = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
	const mr = med(rivals.filter((b) => b.reviews != null).map((b) => b.reviews!));
	const mt = med(rivals.filter((b) => b.rating != null).map((b) => b.rating!));
	const ticksX = [10, 30, 100, 300, 1000, 3000].filter((t) => Math.log10(t + 1) <= xmax);
	const ticksY: number[] = [];
	for (let v = Math.ceil(ymin * 2) / 2; v <= 5; v += 0.5) ticksY.push(v);
	const ahead = (b: Biz) => self && !b.self && b.rating! > (self.rating ?? 0) && b.reviews! > (self.reviews ?? 0);
	return `<svg viewBox="0 0 ${W} ${H}" class="quad">
		${ticksY.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${P.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`).join("")}
		${ticksX.map((v) => `<text x="${X(v)}" y="${H - P.b + 18}" text-anchor="middle">${v.toLocaleString("en-US")}</text>`).join("")}
		${mr != null ? `<line x1="${X(mr)}" x2="${X(mr)}" y1="${P.t}" y2="${H - P.b}" class="md"/><text x="${X(mr) + 4}" y="${P.t + 10}" class="ml">Median ${n0(mr)} reviews</text>` : ""}
		${mt != null ? `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(mt)}" y2="${Y(mt)}" class="md"/><text x="${W - P.r - 4}" y="${Y(mt) - 6}" text-anchor="end" class="ml">Median ${mt.toFixed(1)}</text>` : ""}
		<text x="${(W + P.l) / 2}" y="${H - 6}" text-anchor="middle" class="ax">Google reviews</text>
		${pts
			.filter((b) => !b.self)
			.map((b) => `<circle cx="${X(b.reviews!)}" cy="${Y(b.rating!)}" r="5" fill="${ahead(b) ? C.ahead : C.rival}"><title>${esc(b.name)}: ${b.rating} from ${n0(b.reviews)}</title></circle>`)
			.join("")}
		${self && self.rating != null && self.reviews != null ? `<circle cx="${X(self.reviews)}" cy="${Y(self.rating)}" r="7" fill="${C.us}"/><text x="${X(self.reviews) + 10}" y="${Y(self.rating) + 4}" class="us">You</text>` : ""}
	</svg>
	<div class="lg">${dot(C.us)}You ${dot(C.ahead)}Ahead of you on both ${dot(C.rival)}Other practices nearby</div>`;
}

/** Rings by distance with every rival placed on them. */
function rings(self: Biz | null, rivals: Biz[]) {
	const max = Math.max(1, ...rivals.map((r) => r.distanceKm ?? 0));
	const R = 120;
	const steps = [1, 2, 3, 5].filter((s) => s <= Math.ceil(max));
	return `<svg viewBox="-150 -150 300 300" class="rings">
		${steps.map((s) => `<circle r="${(s / Math.max(...steps)) * R}" class="ring"/><text x="${(s / Math.max(...steps)) * R * 0.7 + 4}" y="${-(s / Math.max(...steps)) * R * 0.7}" class="rl">${s} km</text>`).join("")}
		${rivals
			.map((r, i) => {
				const a = (i * 137.5 * Math.PI) / 180;
				const d = ((r.distanceKm ?? 0) / Math.max(...steps)) * R;
				return `<circle cx="${Math.cos(a) * d}" cy="${Math.sin(a) * d}" r="4.5" fill="${self && (r.rating ?? 0) > (self.rating ?? 0) && (r.reviews ?? 0) > (self.reviews ?? 0) ? C.ahead : C.rival}"><title>${esc(r.name)}, ${r.distanceKm?.toFixed(1)} km</title></circle>`;
			})
			.join("")}
		<circle r="7" fill="${C.us}"/>
	</svg>`;
}

function stars(h: number[] | null, median: number | null) {
	if (!h) return '<p class="m">No star breakdown available.</p>';
	const t = h.reduce((a, b) => a + b, 0) || 1;
	return `<div class="stars">${h
		.map((n, i) => {
			const s = 5 - i;
			const pct = (n / t) * 100;
			return `<div class="sr"><span>${s} ★</span><span class="st"><span style="width:${Math.max(0.5, pct)}%;background:${s <= 2 ? C.bad : C.us}"></span></span><b>${n0(n)}</b><span class="m">${pct.toFixed(1)}%</span></div>`;
		})
		.join("")}</div>
	${median != null ? `<p class="sn">${dot((h[3] + h[4]) / t * 100 > median ? C.bad : C.good)}<b>${(((h[3] + h[4]) / t) * 100).toFixed(1)}%</b> of reviews are 1 or 2 stars. A typical practice nearby: <b>${median.toFixed(1)}%</b>.</p>` : ""}`;
}

export function buildMarketReport(mk: Market, opts: { now?: Date } = {}): string {
	const now = opts.now ?? new Date();
	const date = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
	const self = mk.self;
	const rivals = mk.rivals;
	const sc = mk.scorecard;
	const get = (k: string) => sc.find((m) => m.key === k);
	const rankTxt = (m?: Metric) => (m?.rank ? `${m.rank} of ${m.of}` : "–");
	const behind = sc.filter((m) => m.verdict === "behind").length;
	const ahead = sc.filter((m) => m.verdict === "ahead").length;
	const pack = get("pack"), rating = get("rating"), low = get("low"), speed = get("speed");
	const kpi = (label: string, value: string, sub: string, c: string) => `<div class="k"><div class="kl">${label}</div><div class="kv">${dot(c)}${value}</div><div class="ks">${sub}</div></div>`;
	const col = (m?: Metric) => (m?.verdict === "ahead" ? C.good : m?.verdict === "behind" ? C.bad : C.none);
	const siteRows: [string, (b: Biz) => number | null, (v: number) => string, boolean][] = [
		["Mobile speed", (b) => b.lh?.performance ?? null, (v) => String(v), false],
		["Google SEO score", (b) => b.lh?.seo ?? null, (v) => String(v), false],
		["Accessibility", (b) => b.lh?.accessibility ?? null, (v) => String(v), false],
		["Load time (LCP)", (b) => b.lh?.lcpMs ?? null, (v) => `${(v / 1000).toFixed(1)} s`, true],
		["Page weight", (b) => b.lh?.weightKb ?? null, (v) => `${n0(v)} KB`, true],
		["Words on home page", (b) => b.site?.wordCount ?? null, (v) => n0(v), false],
	];
	const med = (xs: (number | null)[]) => {
		const v = xs.filter((x): x is number => x != null).sort((a, b) => a - b);
		return v.length ? v[Math.floor(v.length / 2)] : null;
	};

	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(mk.name)}: local market report</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,system-ui,sans-serif;color:${C.ink};background:#f5f5f5;font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased}
.page{max-width:1180px;margin:0 auto;padding:32px 24px 64px;display:flex;flex-direction:column;gap:16px}
.card{background:#fff;border:1px solid ${C.line};border-radius:14px;overflow:hidden}
.ch{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid ${C.line}}
.ch h2{font-size:15px;font-weight:600}
.ch .r{margin-left:auto;font-size:12.5px;color:#737373}
.pad{padding:16px 20px}
.m{color:#8a8a8a}
.d{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none;margin-right:7px;vertical-align:1px}
.fav{width:16px;height:16px;border-radius:3px;vertical-align:-3px;margin-right:9px}
header.top{display:flex;align-items:flex-end;gap:20px;padding:8px 4px 8px}
header.top h1{font-size:28px;font-weight:700;letter-spacing:-.02em;line-height:1.15}
header.top p{color:#525252;margin-top:6px;font-size:14.5px}
header.top .meta{margin-left:auto;text-align:right;font-size:12.5px;color:#737373;line-height:1.7}
.kpis{display:grid;grid-template-columns:repeat(4,1fr)}
.k{padding:18px 20px;border-right:1px solid ${C.line}}
.k:last-child{border-right:0}
.kl{font-size:12.5px;color:#737373;font-weight:500}
.kv{font-size:26px;font-weight:700;letter-spacing:-.02em;margin-top:6px;display:flex;align-items:center}
.ks{font-size:12.5px;color:#525252;margin-top:2px}
.verdictline{padding:14px 20px;border-top:1px solid ${C.line};font-size:14px;background:#fafafa}
.grid2{display:grid;grid-template-columns:1.55fr 1fr;gap:16px}
.grid2e{display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th{text-align:left;font-weight:500;color:#737373;font-size:12.5px;padding:10px 16px;border-bottom:1px solid ${C.line};white-space:nowrap}
td{padding:12px 16px;border-bottom:1px solid #f0f0f0;vertical-align:middle}
tr:last-child td{border-bottom:0}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td.v{white-space:nowrap;font-weight:500}
tr.us td{background:#f5f8ff;font-weight:600}
.sub{font-size:12px;color:#8a8a8a;font-weight:400;margin-left:4px}
.fix{padding:14px 20px;border-bottom:1px solid #f0f0f0}
.fix:last-child{border-bottom:0}
.fix b{font-weight:600;display:flex;align-items:center}
.fix p{color:#525252;font-size:13px;margin-top:3px}
.gap{display:flex;align-items:center;gap:10px;margin-top:8px;font-size:12px;color:#737373}
.gt{flex:1;height:5px;background:#eee;border-radius:3px;position:relative}
.gt span{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:${C.us}}
.gt i{position:absolute;top:-4px;width:2px;height:13px;background:${C.ink};border-radius:1px}
.quad{width:100%;height:auto;display:block}
.quad text,.rings text{font-family:Inter,sans-serif;font-size:11px;fill:#8a8a8a}
.quad .g{stroke:#f0f0f0}
.quad .md{stroke:#c4c4c4;stroke-dasharray:3 3}
.quad .ml{font-size:10.5px}
.quad .us{fill:${C.ink};font-weight:600;font-size:12px}
.quad .ax{font-size:11.5px}
.lg{display:flex;flex-wrap:wrap;gap:4px 18px;padding:0 20px 16px;font-size:12.5px;color:#525252}
.wb{display:grid;grid-template-columns:minmax(0,1fr) 120px 36px;gap:10px;align-items:center;padding:7px 20px;font-size:13px}
.wb.us{font-weight:600}
.wn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wt{height:6px;background:#f0f0f0;border-radius:3px;overflow:hidden}
.wt span{display:block;height:100%;border-radius:3px}
.wb b{text-align:right;font-variant-numeric:tabular-nums}
.wh{font-size:12.5px;font-weight:600;color:#737373;padding:12px 20px 4px;display:flex;justify-content:space-between}
.stars{padding:16px 20px 6px;display:flex;flex-direction:column;gap:8px}
.sr{display:grid;grid-template-columns:34px minmax(0,1fr) 54px 50px;gap:12px;align-items:center;font-size:13px}
.st{height:8px;background:#f0f0f0;border-radius:4px;overflow:hidden}
.st span{display:block;height:100%;border-radius:4px}
.sr b{text-align:right;font-variant-numeric:tabular-nums}
.sr .m{text-align:right;font-size:12px}
.sn{padding:8px 20px 16px;font-size:13.5px;display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.rv{padding:14px 20px;border-top:1px solid #f0f0f0;font-size:13px}
.rv .rh{display:flex;gap:10px;align-items:center;font-size:12.5px;color:#737373;margin-bottom:4px}
.rv .rh b{color:${C.ink}}
.rings{width:100%;max-width:300px;display:block;margin:0 auto}
.rings .ring{fill:none;stroke:#e5e5e5}
.rings .rl{font-size:9px}
.h2h{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;border-bottom:1px solid ${C.line}}
.h2h div{padding:14px 10px;font-size:12.5px;color:#737373}
.h2h b{display:block;font-size:22px;color:${C.ink};font-weight:700}
.hr{padding:12px 20px;border-bottom:1px solid #f0f0f0}
.hr:last-child{border-bottom:0}
.hr .hh{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}
.hr .hl{font-size:12px;font-weight:600}
.hb{display:grid;grid-template-columns:62px minmax(0,1fr) 70px;gap:10px;align-items:center;font-size:12.5px;color:#525252;margin-top:3px}
.hb .t{height:6px;background:#f0f0f0;border-radius:3px;overflow:hidden}
.hb .t span{display:block;height:100%;border-radius:3px}
.hb b{text-align:right;color:${C.ink};font-variant-numeric:tabular-nums}
.lst{display:grid;grid-template-columns:repeat(3,1fr)}
.li{display:flex;align-items:center;gap:10px;padding:13px 20px;border-bottom:1px solid #f0f0f0;border-right:1px solid #f0f0f0;font-size:13.5px}
.li .s{margin-left:auto;font-size:12.5px;font-weight:500}
.foot{font-size:12px;color:#8a8a8a;text-align:center;padding-top:8px}
@media (max-width:900px){.grid2,.grid2e{grid-template-columns:1fr}.kpis{grid-template-columns:1fr 1fr}.lst{grid-template-columns:1fr}header.top{flex-direction:column;align-items:flex-start}header.top .meta{margin-left:0;text-align:left}.tw{overflow-x:auto}}
@media print{body{background:#fff}.page{padding:0}.card{break-inside:avoid}}
</style></head><body><div class="page">

<header class="top">
	<div>
		<h1>${esc(mk.name)}</h1>
		<p>Local market report: how you compare with the ${rivals.length} ${esc(mk.niche)}s within ${Math.ceil(Math.max(1, ...rivals.map((r) => r.distanceKm ?? 0)))} km of you, across ${mk.searches.length} searches patients make in ${esc(mk.area)}.</p>
	</div>
	<div class="meta">${esc(mk.location)}<br>${date}</div>
</header>

<section class="card">
	<div class="kpis">
		${kpi("Map pack", pack?.youText ?? "–", pack ? `leader nearby: ${pack.benchText}` : "", col(pack))}
		${kpi("Google rating", rating?.youText ?? "–", rating ? `rank ${rankTxt(rating)} nearby` : "", col(rating))}
		${kpi("1-2 star reviews", low?.youText ?? "–", low ? `local median ${low.benchText}` : "", col(low))}
		${kpi("Mobile speed", speed?.youText ?? "–", speed ? `local median ${speed.benchText}` : "", col(speed))}
	</div>
	<div class="verdictline">${dot(behind > ahead ? C.bad : C.good)}Behind the local market on <b>${behind}</b> of ${sc.filter((m) => m.verdict !== "none").length} measures, ahead on <b>${ahead}</b>.</div>
</section>

<div class="grid2">
	<section class="card">
		<div class="ch"><h2>Scorecard</h2><span class="r">${rivals.length} competitors within ${Math.ceil(Math.max(1, ...rivals.map((r) => r.distanceKm ?? 0)))} km</span></div>
		<div class="tw"><table>
			<thead><tr><th>Metric</th><th class="n">You</th><th class="n">Benchmark</th><th class="n">Rank</th><th>Verdict</th></tr></thead>
			<tbody>${sc
				.map(
					(m) => `<tr><td>${ICON[m.icon] ?? ""}${esc(m.label)}</td><td class="n v">${esc(m.youText)}</td><td class="n">${esc(m.benchText)}<span class="sub">${m.benchKind}</span></td><td class="n">${rankTxt(m)}</td><td class="v">${vd(m.verdict)}</td></tr>`,
				)
				.join("")}</tbody>
		</table></div>
	</section>
	<section class="card">
		<div class="ch"><h2>Fix next</h2></div>
		${mk.fixes
			.slice(0, 4)
			.map((f) => {
				const g =
					f.you != null && f.target != null
						? (() => {
								const max = Math.max(f.you, f.target) * 1.15 || 1;
								return `<div class="gap"><span>${f.lowerIsBetter ? "" : ""}You</span><span class="gt"><span style="width:${(f.you / max) * 100}%"></span><i style="left:${(f.target / max) * 100}%"></i></span><span>Benchmark</span></div>`;
							})()
						: "";
				return `<div class="fix"><b>${dot(f.impact === "high" ? C.bad : f.impact === "medium" ? C.mid : C.none)}${esc(f.title)}</b><p>${esc(f.detail)}</p>${g}</div>`;
			})
			.join("")}
	</section>
</div>

<div class="grid2">
	<section class="card">
		<div class="ch"><h2>Where you stand: rating against reviews</h2></div>
		<div class="pad">${quadrant(self, rivals)}</div>
	</section>
	<section class="card">
		<div class="ch"><h2>Head to head</h2><span class="r">${mk.h2h ? `${esc(mk.h2h.rival.name)}, ${mk.h2h.rival.distanceKm?.toFixed(1)} km` : ""}</span></div>
		${
			mk.h2h
				? `<div class="h2h"><div><b>${mk.h2h.theyLead}</b>they lead</div><div><b>${mk.h2h.youLead}</b>you lead</div><div><b>${mk.h2h.rows.length - mk.h2h.theyLead - mk.h2h.youLead}</b>even or unknown</div></div>
		${mk.h2h.rows
			.map((r) => {
				const tag = r.lead === "them" ? `${dot(C.bad)}They lead` : r.lead === "you" ? `${dot(C.good)}You lead` : `<span class="m">${r.lead === "even" ? "Even" : "No data"}</span>`;
				return `<div class="hr"><div class="hh"><span>${esc(r.label)}</span><span class="hl">${tag}</span></div><div class="hb"><span>You</span><span class="t"><span style="width:100%;background:${C.us};opacity:.85"></span></span><b>${esc(r.you)}</b></div><div class="hb"><span>Them</span><span class="t"><span style="width:100%;background:#c7c7c7"></span></span><b>${esc(r.them)}</b></div></div>`;
			})
			.join("")}`
				: '<div class="pad m">No rival nearby to compare.</div>'
		}
	</section>
</div>

<div class="grid2">
	<section class="card">
		<div class="ch"><h2>Searches patients make</h2><span class="r">Google, as seen from ${esc(mk.area)}</span></div>
		<div class="tw"><table>
			<thead><tr><th>Search</th><th class="n">You</th><th class="n">Map pack</th><th>Map pack #1</th><th>Best competitor</th></tr></thead>
			<tbody>${mk.searches
				.map(
					(s) =>
						`<tr><td>${esc(s.keyword)}</td><td class="n v">${s.done ? (s.organic ? `${dot(s.organic <= 3 ? C.good : s.organic <= 10 ? C.mid : C.bad)}#${s.organic}` : `${dot(C.bad)}<span class="m">Not in top 20</span>`) : '<span class="m">Pending</span>'}</td><td class="n">${s.done ? (s.local ? `#${s.local}` : '<span class="m">Not in pack</span>') : ""}</td><td>${esc(s.packLeader ?? "–")}</td><td>${s.best ? `${esc(s.best.name)} <span class="sub">#${s.best.pos}</span>` : "–"}</td></tr>`,
				)
				.join("")}</tbody>
		</table></div>
	</section>
	<section class="card">
		<div class="ch"><h2>Who wins these searches</h2></div>
		<div class="wh"><span>Top 3 positions</span><span>of ${mk.searches.length}</span></div>
		${bars(mk.winners.top3, mk.searches.length)}
		<div class="wh"><span>Map pack</span><span>of ${mk.searches.length}</span></div>
		${bars(mk.winners.pack, mk.searches.length)}
	</section>
</div>

<div class="grid2e">
	<section class="card">
		<div class="ch"><h2>Your Google reviews</h2><span class="r">${n0(self?.reviews)} reviews, ${self?.rating?.toFixed(1) ?? "–"} stars</span></div>
		${stars(mk.reviews.histogram, mk.reviews.localLowShare)}
		${mk.reviews.sample
			.slice(0, 5)
			.map((r) => `<div class="rv"><div class="rh"><b>${"★".repeat(r.stars ?? 0)}${"☆".repeat(5 - (r.stars ?? 0))}</b><span>${esc(r.when ?? "")}</span><span>${r.reply ? `${dot(C.good)}Replied` : `${dot(C.bad)}No reply`}</span></div>${esc(r.text.slice(0, 260))}${r.text.length > 260 ? "…" : ""}</div>`)
			.join("")}
	</section>
	<section class="card">
		<div class="ch"><h2>Mobile speed</h2><span class="r">Google Lighthouse, out of 100</span></div>
		${bars(mk.winners.speed, 100)}
		<div class="pad" style="border-top:1px solid #f0f0f0;margin-top:10px">
			<div class="tw"><table>
				<thead><tr><th>Website check</th><th class="n">You</th><th class="n">Competitor median</th><th>Verdict</th></tr></thead>
				<tbody>${siteRows
					.map(([l, f, fmt, lower]) => {
						const y = self ? f(self) : null;
						const m2 = med(rivals.map(f));
						const v = y == null || m2 == null ? "none" : y === m2 ? "even" : (lower ? y < m2 : y > m2) ? "ahead" : "behind";
						return `<tr><td>${l}</td><td class="n v">${y == null ? "–" : fmt(y)}</td><td class="n">${m2 == null ? "–" : fmt(m2)}</td><td class="v">${vd(v as Metric["verdict"])}</td></tr>`;
					})
					.join("")}</tbody>
			</table></div>
		</div>
	</section>
</div>

<section class="card">
	<div class="ch"><h2>Competitors nearby</h2><span class="r">Nearest first</span></div>
	<div class="grid2" style="gap:0">
		<div class="tw" style="border-right:1px solid ${C.line}"><table>
			<thead><tr><th>Practice</th><th class="n">Distance</th><th class="n">Rating</th><th class="n">Reviews</th><th class="n">1-2 star</th><th class="n">Map pack</th><th class="n">Top 10</th><th class="n">Speed</th></tr></thead>
			<tbody>${[...(self ? [self] : []), ...rivals]
				.map(
					(b) =>
						`<tr class="${b.self ? "us" : ""}"><td>${esc(b.name)}${b.self ? ' <span class="sub">you</span>' : ""}</td><td class="n">${b.self ? "–" : `${b.distanceKm?.toFixed(1) ?? "–"} km`}</td><td class="n">${b.rating?.toFixed(1) ?? "–"}</td><td class="n">${n0(b.reviews)}</td><td class="n">${b.lowShare == null ? "–" : `${b.lowShare.toFixed(1)}%`}</td><td class="n">${b.pack}</td><td class="n">${b.top10}</td><td class="n">${b.lh?.performance ?? "–"}</td></tr>`,
				)
				.join("")}</tbody>
		</table></div>
		<div class="pad">${rings(self, rivals)}<div class="lg" style="padding:12px 0 0;justify-content:center">${dot(C.us)}You ${dot(C.ahead)}Ahead of you on rating and reviews ${dot(C.rival)}Others</div></div>
	</div>
</section>

<section class="card">
	<div class="ch"><h2>Where patients can find you</h2><span class="r">Searching your practice by name</span></div>
	<div class="lst">${mk.listings
		.map((l) => `<div class="li">${l.key === "google" ? fav("google.com") : fav(l.url ? new URL(l.url).hostname : l.key + ".com")}${esc(l.name)}<span class="s">${l.found ? `${dot(C.good)}Found` : `${dot(C.bad)}Not found`}</span></div>`)
		.join("")}</div>
</section>

<section class="card">
	<div class="ch"><h2>Everything to fix, in order</h2></div>
	${mk.fixes.map((f) => `<div class="fix"><b>${dot(f.impact === "high" ? C.bad : f.impact === "medium" ? C.mid : C.none)}${esc(f.title)}</b><p>${esc(f.detail)}</p></div>`).join("")}
</section>

<p class="foot">Collected from Google Maps, Google Search and Google Lighthouse on ${date}, searching from ${esc(mk.area)}. Positions change with device and exact location. The reviews shown are the ones Google displays first.</p>
</div></body></html>`;
}
