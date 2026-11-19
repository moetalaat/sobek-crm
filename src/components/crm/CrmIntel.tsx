// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { useCallback, useEffect, useState } from "react";
import type { CrmRecord } from "@/lib/crmTypes";
import type { Analysis, Competitor } from "@/lib/intel/types";
import { api } from "./fields";
import { toast } from "./ux";
import { Icon } from "@/components/Icon";

const tone = (v: number | null | undefined, good: number, mid: number) => (v == null ? "var(--s8)" : v >= good ? "var(--good)" : v >= mid ? "var(--s4)" : "var(--bad)");
const Dot = ({ c }: { c: string }) => <span className="dot7" style={{ background: c }} />;
const ago = (ms: number | null) => {
	if (!ms) return "";
	const m = Math.round((Date.now() - ms) / 6e4);
	if (m < 60) return `${Math.max(m, 1)}m ago`;
	if (m < 1440) return `${Math.round(m / 60)}h ago`;
	return `${Math.round(m / 1440)}d ago`;
};

function Row({ c }: { c: Competitor }) {
	return (
		<tr className={c.self ? "me" : ""}>
			<td className="namec">
				<span className="nmw">
					<span className="nm ell">{c.name}</span>
					{c.self ? <span className="incrm">You</span> : null}
				</span>
			</td>
			<td className="num">{c.mapsRank ? `#${c.mapsRank}` : "–"}</td>
			<td className="num">{c.rating?.toFixed(1) ?? "–"}</td>
			<td className="num">{c.reviews?.toLocaleString("en-US") ?? "–"}</td>
			<td className="num">
				{c.site ? (
					<span className="cv">
						<Dot c={tone(c.site.overall, 80, 60)} />
						{c.site.overall}
					</span>
				) : c.siteError ? (
					<span className="cv empty" title={c.siteError}>
						Unreachable
					</span>
				) : c.website ? (
					<span className="cv empty">Checking</span>
				) : (
					<span className="cv empty">No site</span>
				)}
			</td>
			<td className="num">
				{c.site?.speedScore != null ? (
					<span className="cv">
						<Dot c={tone(c.site.speedScore, 80, 50)} />
						{c.site.speedScore}
					</span>
				) : (
					"–"
				)}
			</td>
			<td className="num">{c.top10}</td>
			<td>
				<span className="vis">
					<span style={{ width: `${Math.max(c.visibility, 2)}%` }} />
				</span>
				<span className="num">{c.visibility}</span>
			</td>
		</tr>
	);
}

export function CrmIntel({ record, onSaved }: { record: CrmRecord; onSaved: () => void }) {
	const [a, setA] = useState<Analysis | null | undefined>(undefined);
	const [niche, setNiche] = useState(String(record.data.industry ?? ""));
	const [loc, setLoc] = useState([record.data.city, record.data.country].filter(Boolean).join(", "));
	const [kw, setKw] = useState("");
	const [edit, setEdit] = useState(false);
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState<string | null>(null);

	const load = useCallback(async () => {
		const r = await api<Analysis | null>(`/api/intel/analysis/${record.id}`);
		if (r.ok) setA(r.data);
	}, [record.id]);
	useEffect(() => {
		void load();
	}, [load]);
	useEffect(() => {
		if (!a?.pending) return;
		const t = setInterval(load, 5000);
		return () => clearInterval(t);
	}, [a?.pending, load]);
	useEffect(() => {
		if (!a) return;
		setNiche(a.niche);
		setLoc(a.location);
		setKw(a.keywords.join("\n"));
	}, [a?.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

	const start = async (force = false) => {
		setBusy(true);
		setErr(null);
		const keywords = kw.split("\n").map((k) => k.trim()).filter(Boolean);
		const r = await api<Analysis>(`/api/intel/analysis/${record.id}`, "POST", { niche, location: loc, keywords: keywords.length ? keywords : undefined, force });
		setBusy(false);
		if (!r.ok) return setErr(r.errors.join(". "));
		setA(r.data);
		setEdit(false);
	};
	const save = async () => {
		setBusy(true);
		const r = await api(`/api/intel/report/${record.id}`, "POST");
		setBusy(false);
		if (!r.ok) return setErr(r.errors.join(". "));
		toast("Report saved to the Offering");
		onSaved();
	};

	if (a === undefined) return <section className="card2 skel-card" />;

	const form = (
		<section className="card2">
			<div className="card2-h">
				<h3>{a ? "Analysis settings" : "Analyse against local competitors"}</h3>
			</div>
			<div className="intel-f">
				<label className="rf-f">
					<span className="rf-l">Business type</span>
					<input className="fin" value={niche} placeholder="Plumber" onChange={(e) => setNiche(e.target.value)} />
				</label>
				<label className="rf-f">
					<span className="rf-l">City and country</span>
					<input className="fin" value={loc} placeholder="Leeds, UK" onChange={(e) => setLoc(e.target.value)} />
				</label>
				<label className="rf-f wide">
					<span className="rf-l">Searches to check, one per line</span>
					<textarea className="fin" value={kw} placeholder={niche && loc ? `${niche.toLowerCase()} ${loc.split(",")[0].toLowerCase()}\nbest ${niche.toLowerCase()} in ${loc.split(",")[0].toLowerCase()}\n${niche.toLowerCase()} near me` : ""} onChange={(e) => setKw(e.target.value)} />
				</label>
				{err ? <div className="ferr">{err}</div> : null}
				<div className="intel-acts">
					{a ? (
						<button className="btn sm" onClick={() => setEdit(false)}>
							Cancel
						</button>
					) : null}
					<button className="btn sm primary" disabled={busy} onClick={() => start(!!a)}>
						<Icon name="play_arrow" />
						{a ? "Run again" : "Run analysis"}
					</button>
				</div>
			</div>
		</section>
	);

	if (!a || edit) return form;

	const all = [a.self!, ...a.rivals];
	return (
		<>
			<section className="card2">
				<div className="card2-h">
					<h3>
						{a.niche} in {a.location}
					</h3>
					<span className="card2-n">{a.pending ? `${a.pending} checks running` : a.updatedAt ? `Updated ${ago(a.updatedAt)}` : ""}</span>
					<div className="grow" />
					<button className="btn sm" onClick={() => setEdit(true)}>
						<Icon name="tune" />
						Settings
					</button>
					<button className="btn sm" disabled={busy || !!a.pending} onClick={() => start(true)} title="Collect everything again">
						<Icon name="refresh" />
						Refresh
					</button>
					<a className="btn sm" href={`/api/intel/report/${record.id}`} target="_blank" rel="noreferrer">
						<Icon name="open_in_new" />
						Open report
					</a>
					<button className="btn sm primary" disabled={busy} onClick={save}>
						<Icon name="attach_file" />
						Save to Offering
					</button>
				</div>
				{a.pending ? (
					<div className="find-wait">
						<Icon name="progress_activity" className="spin" />
						<span>Collecting Maps, Google results and site checks. Google searches run in the Chrome window on the PC (start it with <code>pnpm intel</code> if it isn&apos;t open).</span>
					</div>
				) : null}
				{a.errors.length ? <div className="ferr pad">{a.errors.join(". ")}</div> : null}
				<div className="tw">
					<table className="ct intel-t">
						<thead>
							<tr>
								<th className="namec">Business</th>
								<th>Maps</th>
								<th>Rating</th>
								<th>Reviews</th>
								<th>Site health</th>
								<th>Speed</th>
								<th>Top 10</th>
								<th>Visibility</th>
							</tr>
						</thead>
						<tbody>
							{all.map((c) => (
								<Row key={c.key} c={c} />
							))}
						</tbody>
					</table>
				</div>
			</section>

			<section className="card2">
				<div className="card2-h">
					<h3>Searches</h3>
				</div>
				<div className="tw">
					<table className="ct intel-t">
						<thead>
							<tr>
								<th className="namec">Search</th>
								<th>You</th>
								<th>Map pack</th>
								{a.rivals.slice(0, 3).map((r) => (
									<th key={r.key} className="ell" style={{ maxWidth: 140 }} title={r.name}>
										{r.name}
									</th>
								))}
								<th>First in the map pack</th>
							</tr>
						</thead>
						<tbody>
							{a.rows.map((r) => (
								<tr key={r.keyword}>
									<td className="namec">{r.keyword}</td>
									<td className="num">{r.done ? (r.pos.self?.organic ? `#${r.pos.self.organic}` : <span className="muted">Not in top 20</span>) : <span className="muted">Pending</span>}</td>
									<td className="num">{r.done ? (r.pos.self?.local ? `#${r.pos.self.local}` : <span className="muted">No</span>) : ""}</td>
									{a.rivals.slice(0, 3).map((c) => (
										<td key={c.key} className="num">
											{r.done ? (r.pos[c.key]?.organic ? `#${r.pos[c.key].organic}` : "–") : ""}
											{r.pos[c.key]?.local ? <span className="muted"> · map #{r.pos[c.key].local}</span> : null}
										</td>
									))}
									<td className="ell" style={{ maxWidth: 220 }}>
										{r.leader ?? "–"}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>

			<section className="card2">
				<div className="card2-h">
					<h3>What to fix first</h3>
					<span className="card2-n">{a.fixes.length || ""}</span>
				</div>
				{a.fixes.length ? (
					<div className="fixes">
						{a.fixes.map((f, i) => (
							<div key={i} className="fx-r">
								<span className="cv fx-i">
									<Dot c={f.impact === "high" ? "var(--bad)" : f.impact === "medium" ? "var(--s4)" : "var(--s8)"} />
									{f.impact === "high" ? "High" : f.impact === "medium" ? "Medium" : "Low"}
								</span>
								<div>
									<b>{f.title}</b>
									<p>{f.detail}</p>
								</div>
							</div>
						))}
					</div>
				) : (
					<div className="rnone">{a.pending ? "Waiting for the checks" : "Nothing found"}</div>
				)}
			</section>

			{a.self?.site ? (
				<section className="card2">
					<div className="card2-h">
						<h3>Their website</h3>
						<span className="card2-n">{a.self.domain}</span>
					</div>
					<div className="site-g">
						{(
							[
								["Overall", a.self.site.overall],
								["On-page", a.self.site.scores.onPage],
								["Technical", a.self.site.scores.technical],
								["Content", a.self.site.scores.content],
								["Images", a.self.site.scores.images],
								["Mobile", a.self.site.scores.mobile],
								["Speed", a.self.site.speedScore],
							] as [string, number | null][]
						).map(([l, v]) => (
							<div key={l} className="site-s">
								<span className="muted">{l}</span>
								<b className="cv">
									<Dot c={tone(v, 80, 60)} />
									{v ?? "–"}
								</b>
							</div>
						))}
					</div>
					<div className="site-k">
						<div>
							<span className="muted">Title</span>
							{a.self.site.title ?? "Missing"}
						</div>
						<div>
							<span className="muted">Description</span>
							{a.self.site.metaDescription ?? "Missing"}
						</div>
						<div>
							<span className="muted">Main heading</span>
							{a.self.site.h1[0] ?? "Missing"}
						</div>
						<div>
							<span className="muted">Words on page</span>
							{a.self.site.wordCount.toLocaleString("en-US")}
						</div>
					</div>
				</section>
			) : null}
		</>
	);
}
