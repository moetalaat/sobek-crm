// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pop } from "@/components/Pop";
import { columnLabel, display, fieldOf, fieldsOf, fmtDate, fmtMoney, initials, MODULES, optionColor, subtitle as subOf, type CrmRecord, type Field, type Labels, type ModuleKey } from "@/lib/crmTypes";
import { openCompose } from "./Compose";
import { api, FieldInput, Value } from "./fields";
import { useKeys } from "./ux";
import { Icon } from "@/components/Icon";

type FieldFilter = { op: string; value: string; values: string[] };
type Filters = { sys: string[]; fields: Record<string, FieldFilter> };
const SYS = [
	{ k: "touched", label: "Touched records" },
	{ k: "untouched", label: "Untouched records" },
	{ k: "new7", label: "Created in last 7 days" },
	{ k: "mod7", label: "Modified in last 7 days" },
];
const PER = [50, 100, 200];
const DAY = 864e5;

function opsFor(f: Field): { v: string; l: string }[] {
	if (f.type === "date" || f.type === "datetime")
		return [
			{ v: "before", l: "is before" },
			{ v: "after", l: "is after" },
			{ v: "on", l: "is on" },
			{ v: "empty", l: "is empty" },
			{ v: "set", l: "is not empty" },
		];
	if (f.type === "number" || f.type === "currency")
		return [
			{ v: "eq", l: "=" },
			{ v: "gt", l: ">" },
			{ v: "lt", l: "<" },
			{ v: "empty", l: "is empty" },
			{ v: "set", l: "is not empty" },
		];
	return [
		{ v: "contains", l: "contains" },
		{ v: "is", l: "is" },
		{ v: "empty", l: "is empty" },
		{ v: "set", l: "is not empty" },
	];
}

function matches(f: Field, ff: FieldFilter, raw: unknown, labels: Labels): boolean {
	const empty = raw === null || raw === undefined || raw === "";
	if (f.type === "select") return !ff.values.length || ff.values.includes(empty ? "" : String(raw));
	if (ff.op === "empty") return empty;
	if (ff.op === "set") return !empty;
	if (!ff.value) return true;
	if (empty) return false;
	if (f.type === "date" || f.type === "datetime") {
		const d = String(raw).slice(0, 10);
		return ff.op === "before" ? d < ff.value : ff.op === "after" ? d > ff.value : d === ff.value;
	}
	if (f.type === "number" || f.type === "currency") {
		const n = Number(raw);
		const x = Number(ff.value);
		return ff.op === "gt" ? n > x : ff.op === "lt" ? n < x : n === x;
	}
	const s = (f.type === "lookup" ? display(f, raw, labels) : String(raw)).toLowerCase();
	const q = ff.value.toLowerCase();
	return ff.op === "is" ? s === q : s.includes(q);
}

function sortVal(r: CrmRecord, key: string, labels: Labels): string | number {
	if (key === "name") return r.name.toLowerCase();
	if (key === "createdAt") return r.createdAt;
	if (key === "updatedAt") return r.updatedAt;
	const f = fieldOf(r.module, key);
	const v = r.data[key];
	if (v === null || v === undefined || v === "") return "";
	if (f?.type === "number" || f?.type === "currency") return Number(v);
	if (f?.type === "select") return f.options!.findIndex((o) => o.v === v);
	return display(f, v, labels).toLowerCase();
}

/** One cell: the record name links to the record; meta columns are dates. */
function Cell({ r, k, labels }: { r: CrmRecord; k: string; labels: Labels }) {
	if (k === "name")
		return (
			<Link className="nm" href={`/crm/${r.module}/${r.id}`} onClick={(e) => e.stopPropagation()}>
				{r.name}
			</Link>
		);
	if (k === "createdAt" || k === "updatedAt") return <span className="cv muted">{fmtDate(k === "createdAt" ? r.createdAt : r.updatedAt)}</span>;
	return <Value f={fieldOf(r.module, k)} v={r.data[k]} labels={labels} />;
}

function Kanban({ module, rows, labels, onMove }: { module: ModuleKey; rows: CrmRecord[]; labels: Labels; onMove: (id: number, v: string | null) => void }) {
	const def = MODULES[module];
	const f = fieldOf(module, def.kanban!)!;
	const [over, setOver] = useState<string | null>(null);
	const [drag, setDrag] = useState<number | null>(null);
	const cols = [...f.options!.map((o) => o.v), ...(rows.some((r) => !r.data[f.key]) ? [""] : [])];
	return (
		<div className="board">
			{cols.map((c) => {
				const list = rows.filter((r) => String(r.data[f.key] ?? "") === c);
				const sum = module === "deals" ? list.reduce((a, r) => a + (Number(r.data.amount) || 0), 0) : null;
				return (
					<div
						key={c}
						className={`col ${over === c ? "over" : ""}`}
						onDragOver={(e) => (e.preventDefault(), setOver(c))}
						onDragLeave={() => setOver(null)}
						onDrop={() => {
							if (drag !== null) onMove(drag, c || null);
							setOver(null);
							setDrag(null);
						}}
					>
						<div className="col-h">
							<span className="sw" style={{ background: optionColor(f, c) ?? "var(--s8)" }} />
							{c || "None"}
							<span className="n">{list.length}</span>
							{sum !== null ? <span className="csum">{fmtMoney(sum) || "$0"}</span> : null}
						</div>
						{list.map((r) => (
							<Link key={r.id} href={`/crm/${module}/${r.id}`} className={`card ${drag === r.id ? "dragging" : ""}`} draggable onDragStart={() => setDrag(r.id)} onDragEnd={() => setDrag(null)}>
								<div className="ct">{r.name}</div>
								{subOf(r, labels) ? <div className="csub">{subOf(r, labels)}</div> : null}
								<div className="cf">
									{module === "deals" && r.data.amount != null ? <span className="amt">{fmtMoney(r.data.amount)}</span> : null}
									{r.data.due || r.data.closingDate ? (
										<span>
											<Icon name="calendar_today" />
											{fmtDate(r.data.due ?? r.data.closingDate)}
										</span>
									) : null}
									{module === "leads" && r.data.source ? <span>{String(r.data.source)}</span> : null}
									<span className="grow" />
									<span>{fmtDate(r.createdAt)}</span>
								</div>
							</Link>
						))}
					</div>
				);
			})}
		</div>
	);
}

/** Click-away popover anchored under its trigger. */
function Popover({ trigger, children, width = 320 }: { trigger: (toggle: () => void, open: boolean) => React.ReactNode; children: React.ReactNode; width?: number }) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
		document.addEventListener("mousedown", onDown);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);
	return (
		<div className="rel" ref={ref}>
			{trigger(() => setOpen((o) => !o), open)}
			{open ? (
				<div className="pop" style={{ width }}>
					{children}
				</div>
			) : null}
		</div>
	);
}

export function CrmList({ module, records, labels, touched, top }: { module: ModuleKey; records: CrmRecord[]; labels: Labels; touched: number[]; top?: React.ReactNode }) {
	const def = MODULES[module];
	const router = useRouter();
	const pathname = usePathname();
	const sp = useSearchParams();
	const view = sp.get("view") === "kanban" && def.kanban ? "kanban" : "list";
	const stage = sp.get("v");
	const [rows, setRows] = useState(records);
	useEffect(() => setRows(records), [records]);
	const [filters, setFilters] = useState<Filters>({ sys: [], fields: {} });
	const [q, setQ] = useState("");
	const [fq, setFq] = useState("");
	const [cols, setCols] = useState<string[]>(def.columns);
	const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: "createdAt", dir: -1 });
	const [per, setPer] = useState(50);
	const [page, setPage] = useState(0);
	const [sel, setSel] = useState<Set<number>>(new Set());
	const [mass, setMass] = useState(false);
	const touchedSet = useMemo(() => new Set(touched), [touched]);
	const kf = def.kanban ? fieldOf(module, def.kanban) : undefined;
	const searchRef = useRef<HTMLInputElement>(null);
	const keys = useMemo(() => ({ "/": () => searchRef.current?.focus(), n: () => (module === "messages" ? openCompose() : router.push(`/crm/${module}/new`)) }), [router, module]);
	useKeys(keys);
	// Search, filters and sort survive opening a record and coming back.
	const stateKey = `crm.list.${module}`;
	const [restored, setRestored] = useState(false);
	useEffect(() => {
		try {
			const st = JSON.parse(sessionStorage.getItem(stateKey) ?? "null") as { q: string; filters: Filters; sort: { k: string; dir: 1 | -1 }; page: number } | null;
			if (st) {
				setQ(st.q);
				setFilters(st.filters);
				setSort(st.sort);
				setTimeout(() => setPage(st.page), 0);
			}
		} catch {}
		setRestored(true);
	}, [stateKey]);

	useEffect(() => {
		try {
			const c = JSON.parse(localStorage.getItem(`crm.cols.${module}`) ?? "null") as string[] | null;
			if (c?.length) setCols(c.filter((k) => k === "name" || k === "createdAt" || k === "updatedAt" || fieldOf(module, k)));
			const p = Number(localStorage.getItem("crm.per"));
			if (PER.includes(p)) setPer(p);
		} catch {}
	}, [module]);
	const saveCols = (c: string[]) => {
		setCols(c);
		try {
			localStorage.setItem(`crm.cols.${module}`, JSON.stringify(c));
		} catch {}
	};

	const now = Date.now();
	// Everything except the stage tab, so the tab counts stay right.
	const base = useMemo(() => {
		let list = rows;
		const s = q.trim().toLowerCase();
		if (s) list = list.filter((r) => `${r.name} ${Object.values(r.data).join(" ")}`.toLowerCase().includes(s));
		for (const x of filters.sys) {
			if (x === "touched") list = list.filter((r) => touchedSet.has(r.id));
			if (x === "untouched") list = list.filter((r) => !touchedSet.has(r.id));
			if (x === "new7") list = list.filter((r) => r.createdAt >= now - 7 * DAY);
			if (x === "mod7") list = list.filter((r) => r.updatedAt >= now - 7 * DAY);
		}
		for (const [k, ff] of Object.entries(filters.fields)) {
			const f = fieldOf(module, k);
			if (f) list = list.filter((r) => matches(f, ff, r.data[k], labels));
		}
		return list;
	}, [rows, q, filters, labels, module, touchedSet, now]);
	const filtered = useMemo(() => {
		const list = stage !== null && kf && view === "list" ? base.filter((r) => String(r.data[kf.key] ?? "") === stage) : base;
		return [...list].sort((a, b) => {
			const x = sortVal(a, sort.k, labels);
			const y = sortVal(b, sort.k, labels);
			if (x === "" && y !== "") return 1;
			if (y === "" && x !== "") return -1;
			return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
		});
	}, [base, stage, kf, view, sort, labels]);

	const pages = Math.max(1, Math.ceil(filtered.length / per));
	const pg = Math.min(page, pages - 1);
	const shown = filtered.slice(pg * per, pg * per + per);
	const activeCount = filters.sys.length + Object.keys(filters.fields).length;

	const setParam = (k: string, v: string | null) => {
		const p = new URLSearchParams(sp.toString());
		if (v === null) p.delete(k);
		else p.set(k, v);
		router.replace(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false });
	};

	const toggleField = (k: string) =>
		setFilters((F) => {
			const fields = { ...F.fields };
			if (fields[k]) delete fields[k];
			else fields[k] = { op: opsFor(fieldOf(module, k)!)[0].v, value: "", values: [] };
			return { ...F, fields };
		});
	const setField = (k: string, patch: Partial<FieldFilter>) => setFilters((F) => ({ ...F, fields: { ...F.fields, [k]: { ...F.fields[k], ...patch } } }));
	useEffect(() => {
		if (restored) setPage(0);
	}, [filters, per, q, stage, restored]);
	useEffect(() => {
		if (!restored) return;
		try {
			sessionStorage.setItem(stateKey, JSON.stringify({ q, filters, sort, page }));
		} catch {}
	}, [q, filters, sort, page, restored, stateKey]);

	const move = async (id: number, v: string | null) => {
		setRows((rs) => rs.map((r) => (r.id === id ? { ...r, data: { ...r.data, [def.kanban!]: v } } : r)));
		await api(`/api/crm/records/${id}`, "PATCH", { data: { [def.kanban!]: v } });
		router.refresh();
	};

	const bulk = async (body: object) => {
		const r = await api("/api/crm/records", "PATCH", { ids: [...sel], ...body });
		if (!r.ok) return r.errors;
		setSel(new Set());
		router.refresh();
		return [];
	};

	const allFields = fieldsOf(module).filter((f) => f.type !== "textarea" || f.key === "description");
	const fieldList = allFields.filter((f) => f.label.toLowerCase().includes(fq.toLowerCase()));
	const allOnPage = shown.length > 0 && shown.every((r) => sel.has(r.id));
	const person = module === "leads" || module === "contacts" || module === "accounts";

	return (
		<div className="lv">
			<div className="lv-head">
				<h2>
					<Icon name={def.icon} />
					{def.name}
				</h2>
				<span className="lv-n num">{rows.length}</span>
				<div className="grow" />
				<label className="search">
					<Icon name="search" />
					<input ref={searchRef} placeholder={`Search ${def.name.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (setQ(""), e.currentTarget.blur())} title="Search (/)" />
				</label>
				<Popover
					width={300}
					trigger={(toggle, open) => (
						<button className={`tool ${open || activeCount ? "on" : ""}`} onClick={toggle}>
							<Icon name="filter_list" />
							Filter
							{activeCount ? <span className="tool-n">{activeCount}</span> : null}
						</button>
					)}
				>
					<div className="fp">
						<div className="fp-h">
							<label className="search">
								<Icon name="search" />
								<input placeholder="Find a field" value={fq} onChange={(e) => setFq(e.target.value)} autoFocus />
							</label>
							{activeCount ? (
								<button className="linkbtn" onClick={() => setFilters({ sys: [], fields: {} })}>
									Clear
								</button>
							) : null}
						</div>
						<div className="fp-b">
							{SYS.filter((s) => s.label.toLowerCase().includes(fq.toLowerCase())).map((s) => (
								<label key={s.k} className="cfi">
									<input
										type="checkbox"
										checked={filters.sys.includes(s.k)}
										onChange={() =>
											setFilters((F) => ({
												...F,
												sys: F.sys.includes(s.k) ? F.sys.filter((x) => x !== s.k) : [...F.sys.filter((x) => !(s.k === "touched" && x === "untouched") && !(s.k === "untouched" && x === "touched")), s.k],
											}))
										}
									/>
									{s.label}
								</label>
							))}
							<div className="sep" />
							{fieldList.map((f) => {
								const ff = filters.fields[f.key];
								return (
									<div key={f.key}>
										<label className="cfi">
											<input type="checkbox" checked={!!ff} onChange={() => toggleField(f.key)} />
											{f.label}
										</label>
										{ff ? (
											<div className="fx">
												{f.type === "select" ? (
													[...f.options!.map((o) => o.v), ""].map((o) => (
														<label key={o} className="fopt">
															<input type="checkbox" checked={ff.values.includes(o)} onChange={() => setField(f.key, { values: ff.values.includes(o) ? ff.values.filter((x) => x !== o) : [...ff.values, o] })} />
															{o ? <span className="dot7" style={{ background: optionColor(f, o) ?? "var(--s8)" }} /> : null}
															{o || "Empty"}
														</label>
													))
												) : (
													<>
														<select value={ff.op} onChange={(e) => setField(f.key, { op: e.target.value })}>
															{opsFor(f).map((o) => (
																<option key={o.v} value={o.v}>
																	{o.l}
																</option>
															))}
														</select>
														{ff.op !== "empty" && ff.op !== "set" ? (
															<input type={f.type === "date" || f.type === "datetime" ? "date" : f.type === "number" || f.type === "currency" ? "number" : "text"} value={ff.value} autoFocus onChange={(e) => setField(f.key, { value: e.target.value })} />
														) : null}
													</>
												)}
											</div>
										) : null}
									</div>
								);
							})}
						</div>
					</div>
				</Popover>
				{view === "list" ? (
					<Pop
						align="right"
						trigger={(open) => (
							<button className="tool" onClick={open}>
								<Icon name="view_column" />
								Columns
							</button>
						)}
					>
						{() => (
							<>
								{["name", ...fieldsOf(module).filter((f) => f.type !== "textarea").map((f) => f.key), "createdAt", "updatedAt"].map((k) => (
									<button key={k} disabled={k === "name"} onClick={() => saveCols(cols.includes(k) ? cols.filter((c) => c !== k) : [...cols, k])}>
										{columnLabel(module, k)}
										{cols.includes(k) ? <Icon name="check" className="ck" /> : null}
									</button>
								))}
								<div className="sep" />
								<button onClick={() => saveCols(def.columns)}>Reset columns</button>
							</>
						)}
					</Pop>
				) : null}
				{def.kanban ? (
					<div className="seg">
						<button className={view === "list" ? "on" : ""} onClick={() => setParam("view", null)} aria-label="Table">
							<Icon name="table_rows" />
						</button>
						<button className={view === "kanban" ? "on" : ""} onClick={() => setParam("view", "kanban")} aria-label="Board">
							<Icon name="view_kanban" />
						</button>
					</div>
				) : null}
				{module === "messages" ? (
					<button className="addtask" onClick={() => openCompose()} title="New (N)">
						<Icon name="add" />
						New message
					</button>
				) : (
					<Link className="addtask" href={`/crm/${module}/new`} title="New (N)">
						<Icon name="add" />
						New {def.single.toLowerCase()}
					</Link>
				)}
			</div>
			{top}
			{kf && view === "list" ? (
				<div className="lv-tabs">
					<button className={stage === null ? "on" : ""} onClick={() => setParam("v", null)}>
						All <span className="num">{base.length}</span>
					</button>
					{kf.options!.map((o) => {
						const n = base.filter((r) => r.data[kf.key] === o.v).length;
						return (
							<button key={o.v} className={stage === o.v ? "on" : ""} onClick={() => setParam("v", o.v)}>
								<span className="dot7" style={{ background: o.c }} />
								{o.v}
								<span className="num">{n || ""}</span>
							</button>
						);
					})}
				</div>
			) : null}
			{view === "kanban" ? (
				<div className="tbody">
					<Kanban module={module} rows={filtered} labels={labels} onMove={move} />
				</div>
			) : (
				<>
					<div className={`tbody ${sel.size ? "selecting" : ""}`}>
						{rows.length ? (
							<table className="ct">
								<thead>
									<tr>
										<th className="ck">
											<input type="checkbox" checked={allOnPage} onChange={() => setSel(allOnPage ? new Set([...sel].filter((id) => !shown.some((r) => r.id === id))) : new Set([...sel, ...shown.map((r) => r.id)]))} />
										</th>
										{cols.map((k) => (
											<th key={k} className={`sortable ${sort.k === k ? "sorted" : ""} ${k === "name" ? "namec" : ""}`} onClick={() => setSort((s) => ({ k, dir: s.k === k ? ((-s.dir) as 1 | -1) : 1 }))}>
												{columnLabel(module, k).replace(`${def.single} Name`, "Name")}
												{sort.k === k ? <Icon name={sort.dir === 1 ? "arrow_upward" : "arrow_downward"} /> : null}
											</th>
										))}
										<th className="fill" />
									</tr>
								</thead>
								<tbody>
									{shown.map((r) => (
										<tr key={r.id} className={sel.has(r.id) ? "sel" : ""} onClick={() => router.push(`/crm/${module}/${r.id}`)}>
											<td className="ck" onClick={(e) => e.stopPropagation()}>
												<input
													type="checkbox"
													checked={sel.has(r.id)}
													onChange={() => {
														const s = new Set(sel);
														if (s.has(r.id)) s.delete(r.id);
														else s.add(r.id);
														setSel(s);
													}}
												/>
											</td>
											{cols.map((k) => (
												<td key={k} className={k === "name" ? "namec" : ""}>
													{k === "name" && person ? (
														<span className="nmw">
															<span className={`av ${module === "accounts" ? "sq" : ""}`}>{initials(r.name)}</span>
															<Cell r={r} k={k} labels={labels} />
														</span>
													) : (
														<Cell r={r} k={k} labels={labels} />
													)}
												</td>
											))}
											<td className="fill" />
										</tr>
									))}
								</tbody>
							</table>
						) : (
							<div className="cempty-l">
								<Icon name={def.icon} />
								<b>No {def.name.toLowerCase()} yet</b>
								{module === "messages" ? (
									<button className="btn primary" onClick={() => openCompose()}>
										<Icon name="add" />
										New message
									</button>
								) : (
									<Link className="btn primary" href={`/crm/${module}/new`}>
										<Icon name="add" />
										New {def.single.toLowerCase()}
									</Link>
								)}
							</div>
						)}
						{rows.length && !filtered.length ? <div className="empty-list">No {def.name.toLowerCase()} match</div> : null}
					</div>
					{filtered.length > PER[0] ? (
						<div className="cfoot">
							<span className="num">{filtered.length} {filtered.length === 1 ? "record" : "records"}</span>
							<span className="grow" />
							<select
								value={per}
								onChange={(e) => {
									setPer(Number(e.target.value));
									try {
										localStorage.setItem("crm.per", e.target.value);
									} catch {}
								}}
							>
								{PER.map((p) => (
									<option key={p} value={p}>
										{p} per page
									</option>
								))}
							</select>
							<span className="num">
								{pg * per + 1}–{Math.min(filtered.length, pg * per + per)}
							</span>
							<button className="ib" disabled={pg === 0} onClick={() => setPage(pg - 1)} aria-label="Previous page">
								<Icon name="chevron_left" />
							</button>
							<button className="ib" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)} aria-label="Next page">
								<Icon name="chevron_right" />
							</button>
						</div>
					) : null}
				</>
			)}
			{sel.size ? (
				<div className="bulk">
					<span className="n">{sel.size} selected</span>
					<span className="vr" />
					<button onClick={() => setMass(true)}>
						<Icon name="edit" />
						Update field
					</button>
					<Pop
						className="bwrap"
						trigger={(o) => (
							<button onClick={o}>
								<Icon name="delete" />
								Delete
							</button>
						)}
					>
						{(c) => (
							<button style={{ color: "var(--bad)" }} onClick={() => (c(), bulk({ delete: true }))}>
								Delete {sel.size} {sel.size === 1 ? def.single.toLowerCase() : def.name.toLowerCase()}
							</button>
						)}
					</Pop>
					<span className="vr" />
					<button onClick={() => setSel(new Set())} aria-label="Clear selection">
						<Icon name="close" />
					</button>
				</div>
			) : null}
			{mass ? <MassUpdate module={module} n={sel.size} labels={labels} onClose={() => setMass(false)} onApply={(patch) => bulk({ patch })} /> : null}
		</div>
	);
}

function MassUpdate({ module, n, labels, onClose, onApply }: { module: ModuleKey; n: number; labels: Labels; onClose: () => void; onApply: (patch: object) => Promise<string[]> }) {
	const fields = fieldsOf(module).filter((f) => !f.required && f.type !== "textarea");
	const [key, setKey] = useState(fields.find((f) => f.type === "select")?.key ?? fields[0].key);
	const [v, setV] = useState<string | number | null>(null);
	const [lab, setLab] = useState<Labels>(labels);
	const [err, setErr] = useState<string[]>([]);
	const f = fieldOf(module, key)!;
	return (
		<>
			<div className="scrim" onClick={onClose} />
			<div className="modal">
				<h3>
					Mass update {n} {n === 1 ? MODULES[module].single.toLowerCase() : MODULES[module].name.toLowerCase()}
				</h3>
				<div className="f">
					<label>Field</label>
					<select value={key} onChange={(e) => (setKey(e.target.value), setV(null))}>
						{fields.map((x) => (
							<option key={x.key} value={x.key}>
								{x.label}
							</option>
						))}
					</select>
				</div>
				<div className="f">
					<label>New value</label>
					<FieldInput key={key} f={f} value={v} labels={lab} onChange={(x, l) => (setV(x), l && typeof x === "number" ? setLab({ ...lab, [x]: l }) : null)} />
				</div>
				{err.length ? <div className="f e">{err.join(". ")}</div> : null}
				<div className="mf">
					<button className="btn" onClick={onClose}>
						Cancel
					</button>
					<button
						className="btn primary"
						onClick={async () => {
							const e = await onApply({ [key]: v });
							if (e.length) setErr(e);
							else onClose();
						}}
					>
						Update
					</button>
				</div>
			</div>
		</>
	);
}
