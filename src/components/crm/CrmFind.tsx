// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { domainOf, isMid, midBand, type Search } from "@/lib/intel/types";
import { api } from "./fields";
import { toast } from "./ux";
import { Icon } from "@/components/Icon";

type S = Search & { inCrm: Record<number, { id: number; module: string }> };
type Queue = { queued: number; running: number; workerSeen: number | null };

const ago = (ms: number | null) => {
	if (!ms) return "";
	const m = Math.round((Date.now() - ms) / 6e4);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	if (m < 1440) return `${Math.round(m / 60)}h ago`;
	return `${Math.round(m / 1440)}d ago`;
};

export function CrmFind({ initial, queue: q0 }: { initial: S[]; queue: Queue }) {
	const router = useRouter();
	const [searches, setSearches] = useState(initial);
	const [queue, setQueue] = useState(q0);
	const [sel, setSel] = useState<string | null>(initial[0]?.key ?? null);
	const [niche, setNiche] = useState("");
	const [loc, setLoc] = useState("");
	const [limit, setLimit] = useState(20);
	const [picked, setPicked] = useState<Set<number>>(new Set());
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState<string | null>(null);
	const [mid, setMid] = useState(true);
	const cur = searches.find((s) => s.key === sel) ?? null;
	const working = searches.some((s) => s.status === "queued" || s.status === "running");

	const reload = async () => {
		const r = await api<{ searches: S[]; queue: Queue }>("/api/intel/search");
		if (r.ok) {
			setSearches(r.data.searches);
			setQueue(r.data.queue);
		}
	};
	useEffect(() => {
		if (!working) return;
		const t = setInterval(reload, 4000);
		return () => clearInterval(t);
	}, [working]);
	useEffect(() => setPicked(new Set()), [sel]);

	const search = async (force = false, q = niche, l = loc) => {
		if (!q.trim() || !l.trim()) return setErr("Add what to look for and where");
		setErr(null);
		setBusy(true);
		const r = await api<{ search: S }>("/api/intel/search", "POST", { query: q, location: l, limit, force });
		setBusy(false);
		if (!r.ok) return setErr(r.errors.join(". "));
		await reload();
		setSel(r.data.search.key);
	};
	const add = async () => {
		if (!cur) return;
		setBusy(true);
		const r = await api<{ ids: number[] }>("/api/intel/search/import", "POST", { key: cur.key, indexes: [...picked], niche: cur.query });
		setBusy(false);
		if (!r.ok) return setErr(r.errors.join(". "));
		toast(`${r.data.ids.length} ${r.data.ids.length === 1 ? "lead" : "leads"} added`);
		setPicked(new Set());
		await reload();
		router.refresh();
	};
	const places = cur?.places ?? [];
	const shown = places.map((p, i) => ({ p, i })).filter(({ p }) => !mid || isMid(p, cur?.query));
	const MID = midBand(cur?.query);
	const free = shown.map(({ i }) => i).filter((i) => !cur?.inCrm[i]);
	const allPicked = free.length > 0 && free.every((i) => picked.has(i));
	const workerStale = (queue.queued || queue.running) && (!queue.workerSeen || Date.now() - queue.workerSeen > 2 * 6e4);

	return (
		<div className="lv">
			<div className="lv-head">
				<h2>
					<Icon name="pin_drop" />
					Find businesses
				</h2>
				<div className="grow" />
				<form
					className="find-f"
					onSubmit={(e) => {
						e.preventDefault();
						void search();
					}}
				>
					<input className="fin" placeholder="Plumber" value={niche} onChange={(e) => setNiche(e.target.value)} aria-label="Business type" />
					<input className="fin" placeholder="Leeds, UK" value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="City and country" />
					<select className="fin" value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="How many">
						{[20, 40, 60].map((n) => (
							<option key={n} value={n}>
								{n} results
							</option>
						))}
					</select>
					<button className="addtask" disabled={busy}>
						<Icon name="search" />
						Search Maps
					</button>
				</form>
			</div>
			{err ? <div className="ferr find-err">{err}</div> : null}
			<div className="find">
				<aside className="find-l">
					{searches.length ? (
						searches.map((s) => (
							<button key={s.key} className={`find-s ${sel === s.key ? "on" : ""}`} onClick={() => setSel(s.key)}>
								<span className="find-q ell">
									{s.query} <span className="muted">in</span> {s.location}
								</span>
								<span className="find-m">
									{s.status === "queued" || s.status === "running" ? (
										<>
											<Icon name="progress_activity" className="spin" />
											{s.status === "running" ? "Searching" : "Waiting"}
										</>
									) : s.status === "error" ? (
										<span className="bad">Failed</span>
									) : (
										<>
											{s.places.filter((p) => !p.sponsored).length} found · {ago(s.at)}
										</>
									)}
								</span>
							</button>
						))
					) : (
						<div className="rnone">No searches yet</div>
					)}
				</aside>
				<div className="find-r">
					{cur ? (
						<>
							<div className="find-h">
								<b>
									{cur.query} in {cur.location}
								</b>
								<span className="muted">{cur.at ? `Searched ${ago(cur.at)}` : ""}</span>
								<div className="grow" />
								<div className="seg" title={`Rating ${MID.minRating}-${MID.maxRating}, ${MID.minReviews}-${MID.maxReviews} reviews, not in the Maps top ${MID.minRank - 1}, has a website`}>
									<button className={mid ? "on" : ""} onClick={() => setMid(true)}>
										Mid-level {places.filter((p) => isMid(p, cur?.query)).length}
									</button>
									<button className={!mid ? "on" : ""} onClick={() => setMid(false)}>
										All {places.length}
									</button>
								</div>
								{cur.status === "cached" || cur.status === "done" ? (
									<button className="btn sm" onClick={() => search(true, cur.query, cur.location)}>
										<Icon name="refresh" />
										Search again
									</button>
								) : null}
								<button className="btn sm primary" disabled={!picked.size || busy} onClick={add}>
									<Icon name="add" />
									Add {picked.size || ""} to CRM
								</button>
							</div>
							{cur.status === "queued" || cur.status === "running" ? (
								<div className="find-wait">
									<Icon name="progress_activity" className="spin" />
									{workerStale ? (
										<span>
											Waiting for the browser worker. Start it on the PC with <code>pnpm intel</code>.
										</span>
									) : (
										<span>{cur.status === "running" ? "Reading Google Maps in the Chrome window" : "Queued"}</span>
									)}
								</div>
							) : cur.error ? (
								<div className="find-wait bad">{cur.error}</div>
							) : (
								<div className="tbody">
									<table className="ct">
										<thead>
											<tr>
												<th className="ck">
													<input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(free))} />
												</th>
												<th>#</th>
												<th className="namec">Business</th>
												<th>Rating</th>
												<th>Reviews</th>
												<th>Website</th>
												<th>Phone</th>
												<th>Address</th>
												<th className="fill" />
											</tr>
										</thead>
										<tbody>
											{shown.map(({ p, i }) => {
												const have = cur.inCrm[i];
												return (
													<tr key={i} className={picked.has(i) ? "sel" : ""} onClick={() => !have && setPicked((s) => (s.has(i) ? (s.delete(i), new Set(s)) : new Set(s.add(i))))}>
														<td className="ck" onClick={(e) => e.stopPropagation()}>
															{have ? null : (
																<input
																	type="checkbox"
																	checked={picked.has(i)}
																	onChange={() => {
																		const s = new Set(picked);
																		if (s.has(i)) s.delete(i);
																		else s.add(i);
																		setPicked(s);
																	}}
																/>
															)}
														</td>
														<td className="num">{p.sponsored ? <span className="muted">Ad</span> : p.rank}</td>
														<td className="namec">
															<span className="nmw">
																<span className="nm ell">{p.name}</span>
																{have ? (
																	<Link className="incrm" href={`/crm/${have.module}/${have.id}`} onClick={(e) => e.stopPropagation()}>
																		In CRM
																	</Link>
																) : null}
															</span>
														</td>
														<td className="num">{p.rating?.toFixed(1) ?? "–"}</td>
														<td className="num">{p.reviews?.toLocaleString("en-US") ?? "–"}</td>
														<td>
															{p.website ? (
																<a className="cv lnk" href={p.website} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
																	<span className="ell">{domainOf(p.website)}</span>
																	<Icon name="open_in_new" />
																</a>
															) : (
																<span className="cv empty">No website</span>
															)}
														</td>
														<td className="num">{p.phone ?? "–"}</td>
														<td className="ell" style={{ maxWidth: 240 }}>
															{p.mapsUrl ? (
																<a className="cv lnk" href={p.mapsUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
																	<span className="ell">{p.address ?? "Maps"}</span>
																</a>
															) : (
																(p.address ?? "–")
															)}
														</td>
														<td className="fill" />
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>
							)}
						</>
					) : (
						<div className="cempty-l">
							<Icon name="pin_drop" />
							<b>No searches yet</b>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
