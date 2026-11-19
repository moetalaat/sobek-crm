// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { BRAND } from "@/brand";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { initials, MODULE_KEYS, MODULES, type ActivityItem } from "@/lib/crmTypes";
import { useKeys } from "./ux";
import { Icon } from "@/components/Icon";

const ME = BRAND.owner;
const time = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
function dayLabel(ms: number) {
	const d = new Date(ms);
	const today = new Date();
	const y = new Date(Date.now() - 864e5);
	if (d.toDateString() === today.toDateString()) return "Today";
	if (d.toDateString() === y.toDateString()) return "Yesterday";
	return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(d.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}) });
}
function ago(ms: number) {
	const m = Math.round((Date.now() - ms) / 6e4);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	if (m < 1440) return `${Math.round(m / 60)}h ago`;
	const d = Math.round(m / 1440);
	return d === 1 ? "yesterday" : `${d} days ago`;
}

function RecordLink({ a }: { a: ActivityItem }) {
	const inner = (
		<>
			<Icon name={MODULES[a.module].icon} />
			<span className="ell">{a.recordName}</span>
		</>
	);
	return a.recordId ? (
		<Link className="act-rec" href={`/crm/${a.module}/${a.recordId}`}>
			{inner}
		</Link>
	) : (
		<span className="act-rec gone" title="Deleted">
			{inner}
		</span>
	);
}

export function CrmActivity({ initial, actors }: { initial: ActivityItem[]; actors: string[] }) {
	const [items, setItems] = useState(initial);
	const [actor, setActor] = useState("");
	const [module, setModule] = useState("");
	const [q, setQ] = useState("");
	const [more, setMore] = useState(initial.length === 100);
	const [busy, setBusy] = useState(false);
	const first = useRef(true);
	const searchRef = useRef<HTMLInputElement>(null);
	const keys = useMemo(() => ({ "/": () => searchRef.current?.focus() }), []);
	useKeys(keys);

	const query = (before?: number) => {
		const p = new URLSearchParams();
		if (actor) p.set("actor", actor);
		if (module) p.set("module", module);
		if (q.trim()) p.set("q", q.trim());
		if (before) p.set("before", String(before));
		return `/api/crm/activity?${p}`;
	};
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		const t = setTimeout(async () => {
			const r = await fetch(query());
			if (!r.ok) return;
			const xs = (await r.json()) as ActivityItem[];
			setItems(xs);
			setMore(xs.length === 100);
		}, 200);
		return () => clearTimeout(t);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [actor, module, q]);
	const loadMore = async () => {
		setBusy(true);
		const r = await fetch(query(items[items.length - 1]?.id));
		const xs = (await r.json()) as ActivityItem[];
		setItems((o) => [...o, ...xs]);
		setMore(xs.length === 100);
		setBusy(false);
	};

	// Where you stopped: your latest entry, and what others did after it. Based on the unfiltered first page.
	const mine = initial.find((a) => a.actor === ME);
	const since = mine ? initial.filter((a) => a.actor !== ME && a.at > mine.at) : [];
	const people = [...new Set([ME, ...actors])];

	const days: { day: string; items: ActivityItem[] }[] = [];
	for (const a of items) {
		const k = dayLabel(a.at);
		if (days[days.length - 1]?.day !== k) days.push({ day: k, items: [] });
		days[days.length - 1].items.push(a);
	}

	return (
		<div className="lv">
			<div className="lv-head">
				<h2>
					<Icon name="history" />
					Activity
				</h2>
				<div className="grow" />
				<label className="search">
					<Icon name="search" />
					<input ref={searchRef} placeholder="Search activity" value={q} onChange={(e) => setQ(e.target.value)} title="Search (/)" />
				</label>
				<select className="fin act-sel" value={module} onChange={(e) => setModule(e.target.value)} aria-label="Module">
					<option value="">All modules</option>
					{MODULE_KEYS.map((m) => (
						<option key={m} value={m}>
							{MODULES[m].name}
						</option>
					))}
				</select>
				<div className="seg">
					<button className={actor === "" ? "on" : ""} onClick={() => setActor("")}>
						Everyone
					</button>
					{people.map((p) => (
						<button key={p} className={actor === p ? "on" : ""} onClick={() => setActor(p)}>
							{p === ME ? "Me" : p}
						</button>
					))}
				</div>
			</div>
			<div className="tbody act">
				{mine ? (
					<div className="act-left">
						<div className="act-left-t">
							<span className="act-left-l">You left off</span>
							<span className="act-left-w">{ago(mine.at)}</span>
						</div>
						<div className="act-left-r">
							<span>{mine.text}</span>
							<RecordLink a={mine} />
							<span className="grow" />
							{mine.recordId ? (
								<Link className="btn sm primary" href={`/crm/${mine.module}/${mine.recordId}`}>
									Continue
									<Icon name="arrow_forward" />
								</Link>
							) : null}
						</div>
						{since.length ? (
							<div className="act-left-s">
								Since then: {since.length} {since.length === 1 ? "change" : "changes"} by {[...new Set(since.map((a) => a.actor))].join(", ")}
							</div>
						) : null}
					</div>
				) : null}
				{days.length ? (
					days.map((g) => (
						<div key={g.day} className="act-day">
							<div className="act-dh">{g.day}</div>
							{g.items.map((a) => (
								<div key={a.id} className="act-r">
									<span className={`av act-av ${a.actor === ME ? "me" : ""}`} title={a.actor}>
										{initials(a.actor)}
									</span>
									<div className="act-b">
										<div className="act-l">
											<RecordLink a={a} />
											<span className="act-t">{a.text}</span>
										</div>
										{a.detail ? <div className="act-d">{a.detail}</div> : null}
									</div>
									<span className="act-who">
										<b>{a.actor === ME ? "You" : a.actor}</b>
										{time(a.at)}
									</span>
								</div>
							))}
						</div>
					))
				) : (
					<div className="cempty-l">
						<Icon name="history" />
						<b>No activity{actor || module || q ? " matches" : " yet"}</b>
					</div>
				)}
				{more ? (
					<div className="act-more">
						<button className="btn" disabled={busy} onClick={loadMore}>
							{busy ? "Loading" : "Show older"}
						</button>
					</div>
				) : null}
			</div>
		</div>
	);
}
