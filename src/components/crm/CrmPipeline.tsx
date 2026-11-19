// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pop } from "@/components/Pop";
import { Ms } from "@/components/Ms";
import { fieldOf, READY_STATUS, splitTags, type Values } from "@/lib/crmTypes";
import { Channels } from "./Channels";
import { CrmLeadDrawer } from "./CrmLeadDrawer";
import { api } from "./fields";
import { toast } from "./ux";

export type PipeCard = {
	id: number;
	name: string;
	status: string;
	city: string;
	niche: string;
	rating: number | null;
	reviews: number | null;
	tags: string;
	channels: Values;
	offerings: string[];
	hasOffering: boolean;
	drafts: number;
	sent: number;
	replied: boolean;
	findings: number;
	updatedAt: number;
};

const STAGES = fieldOf("leads", "status")!.options!;
/** Stages that pile up by nature, so they stay off the board until asked for. */
const OPTIONAL = ["New", "Not a fit", "Lost"];
const SHOW_KEY = "crm.pipeline.show";

/** The lead pipeline: one column per lead status. Drag a card to move it, click it to open the drawer. */
export function CrmPipeline({ cards: initial }: { cards: PipeCard[] }) {
	const router = useRouter();
	const [cards, setCards] = useState(initial);
	useEffect(() => setCards(initial), [initial]);
	const [q, setQ] = useState("");
	const [city, setCity] = useState("");
	const [tags, setTags] = useState<string[]>([]);
	const [drag, setDrag] = useState<number | null>(null);
	const [over, setOver] = useState<string | null>(null);
	const [open, setOpen] = useState<number | null>(null);
	const [show, setShow] = useState<string[]>([]);
	useEffect(() => {
		try {
			const s = JSON.parse(localStorage.getItem(SHOW_KEY) ?? "[]") as string[];
			if (Array.isArray(s)) setShow(s.filter((x) => OPTIONAL.includes(x)));
		} catch {}
	}, []);
	const toggle = (s: string) =>
		setShow((cur) => {
			const next = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
			try {
				localStorage.setItem(SHOW_KEY, JSON.stringify(next));
			} catch {}
			return next;
		});

	const cities = useMemo(() => [...new Set(initial.map((c) => c.city).filter(Boolean))].sort(), [initial]);
	const tagCounts = useMemo(() => {
		const m = new Map<string, number>();
		for (const c of cards) for (const t of splitTags(c.tags)) m.set(t, (m.get(t) ?? 0) + 1);
		return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
	}, [cards]);
	const shown = cards.filter((c) => (!city || c.city === city) && (!tags.length || splitTags(c.tags).some((t) => tags.includes(t))) && (!q.trim() || `${c.name} ${c.city} ${c.niche} ${c.tags}`.toLowerCase().includes(q.trim().toLowerCase())));
	const inStage = useCallback((s: string) => shown.filter((c) => c.status === s).sort((a, b) => b.updatedAt - a.updatedAt), [shown]);
	const columns = STAGES.filter((s) => !OPTIONAL.includes(s.v) || show.includes(s.v));
	const dragging = drag !== null ? cards.find((c) => c.id === drag) : null;

	const move = async (id: number, status: string) => {
		const was = cards.find((c) => c.id === id);
		if (!was || was.status === status) return;
		if (status === READY_STATUS && !was.hasOffering) return toast("Add an offering first");
		setCards((cs) => cs.map((c) => (c.id === id ? { ...c, status } : c)));
		const r = await api(`/api/crm/records/${id}`, "PATCH", { data: { status } });
		if (!r.ok) {
			setCards((cs) => cs.map((c) => (c.id === id ? was : c)));
			return toast(r.errors[0]?.replace(/^\w+: /, "") ?? "Couldn't move it");
		}
		toast(`${was.name} moved to ${status}`);
		router.refresh();
	};
	const onStep = useCallback(
		(dir: 1 | -1) => {
			const cur = cards.find((c) => c.id === open);
			if (!cur) return;
			const list = inStage(cur.status);
			const next = list[list.findIndex((c) => c.id === cur.id) + dir];
			if (next) setOpen(next.id);
		},
		[cards, open, inStage],
	);
	const closeDrawer = useCallback(() => setOpen(null), []);
	const onDrawerChange = useCallback((id: number, patch: { status?: string; tags?: string }) => setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c))), []);

	return (
		<div className={`lv ${open !== null ? "has-drawer" : ""}`}>
			<div className="lv-head pipe-head">
				<h2>
					<Ms name="view_kanban" />
					Pipeline
				</h2>
				<span className="lv-n num">{columns.reduce((a, s) => a + inStage(s.v).length, 0)}</span>
				<div className="pshow">
					{OPTIONAL.map((s) => (
						<label key={s} className="pchk">
							<input type="checkbox" checked={show.includes(s)} onChange={() => toggle(s)} />
							{s}
							<span className="num">{inStage(s).length}</span>
						</label>
					))}
				</div>
				<div className="grow" />
				<label className="search">
					<Ms name="search" />
					<input placeholder="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />
				</label>
				<Pop
					align="right"
					trigger={(o) => (
						<button className="btn pfilter" onClick={o}>
							Tags
							{tags.length ? <span className="num">{tags.length}</span> : null}
							<Ms name="expand_more" />
						</button>
					)}
				>
					{() => (
						<>
							{tagCounts.map(([t, n]) => (
								<button key={t} onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>
									<Ms name={tags.includes(t) ? "check_box" : "check_box_outline_blank"} />
									<span className="ell">{t}</span>
									<span className="msub num">{n}</span>
								</button>
							))}
							{tags.length ? (
								<>
									<div className="sep" />
									<button onClick={() => setTags([])}>Clear</button>
								</>
							) : null}
						</>
					)}
				</Pop>
				<select className="fin act-sel" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
					<option value="">All cities</option>
					{cities.map((c) => (
						<option key={c} value={c}>
							{c}
						</option>
					))}
				</select>
				<Link className="addtask" href="/crm/find">
					<Ms name="add" />
					Find businesses
				</Link>
			</div>
			<div className="tbody pipe-wrap">
				<div className="board pipe">
					{columns.map((s) => {
						const list = inStage(s.v);
						const blocked = s.v === READY_STATUS && dragging && !dragging.hasOffering;
						return (
							<div
								key={s.v}
								className={`col ${over === s.v && !blocked ? "over" : ""} ${blocked ? "blocked" : ""}`}
								onDragOver={(e) => (e.preventDefault(), setOver(s.v))}
								onDragLeave={() => setOver(null)}
								onDrop={() => {
									if (drag !== null) void move(drag, s.v);
									setDrag(null);
									setOver(null);
								}}
							>
								<div className="col-h">
									<span className="sw" style={{ background: s.c }} />
									{s.v}
									<span className="n">{list.length}</span>
								</div>
								{list.map((c) => (
									<Link
										key={c.id}
										href={`/crm/leads/${c.id}`}
										className={`card pcard ${drag === c.id ? "dragging" : ""} ${open === c.id ? "sel" : ""}`}
										draggable
										onDragStart={() => setDrag(c.id)}
										onDragEnd={() => setDrag(null)}
										onClick={(e) => {
											if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
											e.preventDefault();
											setOpen(c.id);
										}}
									>
										<div className="ct">{c.name}</div>
										<div className="csub">{[c.niche, c.city].filter(Boolean).join(" · ")}</div>
										<Channels data={c.channels} />
										{splitTags(c.tags).length ? (
											<div className="ptags">
												{splitTags(c.tags).map((t) => (
													<span key={t} className="tagc">
														{t}
													</span>
												))}
											</div>
										) : null}
										{c.offerings.length ? <div className="poffer">{c.offerings.join(", ")}</div> : null}
										<div className="cf">
											{c.rating != null ? (
												<span>
													<Ms name="star" fill />
													{c.rating.toFixed(1)}
													{c.reviews != null ? ` (${c.reviews})` : ""}
												</span>
											) : null}
											{c.findings ? (
												<span title="Research findings">
													<Ms name="lightbulb" />
													{c.findings}
												</span>
											) : null}
											<span className="grow" />
											{c.replied ? <span className="pst">Replied</span> : c.sent ? <span className="pst">Sent</span> : c.drafts ? <span className="pst" title="A message is drafted and waiting for you">Draft ready</span> : null}
										</div>
									</Link>
								))}
							</div>
						);
					})}
				</div>
			</div>
			{open !== null ? <CrmLeadDrawer id={open} onClose={closeDrawer} onStep={onStep} onChange={onDrawerChange} /> : null}
		</div>
	);
}
