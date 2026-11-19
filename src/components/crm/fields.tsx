// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { display, MODULES, optionColor, splitTags, type Field, type Labels, type ModuleKey } from "@/lib/crmTypes";
import { TagInput } from "./TagInput";
import { Icon } from "@/components/Icon";

/** A field value read-only: select dot, links for url/email/phone/lookup, money, dates. */
export function Value({ f, v, labels = {}, long }: { f: Field | undefined; v: unknown; labels?: Labels; long?: boolean }) {
	if (v === null || v === undefined || v === "") return <span className="cv empty">—</span>;
	const text = display(f, v, labels);
	if (!f) return <span className="cv">{text}</span>;
	switch (f.type) {
		case "select":
			return (
				<span className="cv">
					<span className="dot7" style={{ background: optionColor(f, v) ?? "var(--s8)" }} />
					{text}
				</span>
			);
		case "url":
			return (
				<a className="cv lnk" href={String(v)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title={String(v)}>
					<span className="ell">{text}</span>
					<Icon name="open_in_new" />
				</a>
			);
		case "email":
			return (
				<a className="cv lnk" href={`mailto:${v}`} onClick={(e) => e.stopPropagation()}>
					<span className="ell">{text}</span>
				</a>
			);
		case "phone":
			return (
				<a className="cv lnk" href={`tel:${String(v).replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()}>
					{text}
				</a>
			);
		case "lookup": {
			const l = labels[Number(v)];
			return l ? (
				<Link className="cv lnk" href={`/crm/${l.module}/${v}`} onClick={(e) => e.stopPropagation()}>
					<Icon name={MODULES[l.module].icon} />
					<span className="ell">{l.name}</span>
				</Link>
			) : (
				<span className="cv empty">—</span>
			);
		}
		case "tags":
			return (
				<span className="cv ptags">
					{splitTags(v).map((t) => (
						<span key={t} className="tagc">
							{t}
						</span>
					))}
				</span>
			);
		case "textarea":
			return <span className={`cv ${long ? "long" : "ell"}`}>{long ? String(v) : String(v).split("\n")[0]}</span>;
		default:
			return <span className="cv ell">{text}</span>;
	}
}

type Hit = { id: number; name: string; module: ModuleKey; sub: string };

/** Searchable picker for a lookup field, like a classic CRM lookup box. */
export function LookupInput({ f, value, labels, onChange, autoFocus }: { f: Field; value: unknown; labels: Labels; onChange: (id: number | null, label?: { name: string; module: ModuleKey }) => void; autoFocus?: boolean }) {
	const cur = value ? labels[Number(value)] : undefined;
	const [q, setQ] = useState("");
	const [open, setOpen] = useState(!!autoFocus && !cur);
	const [hits, setHits] = useState<Hit[]>([]);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const t = setTimeout(async () => {
			const r = await fetch(`/api/crm/search?q=${encodeURIComponent(q || " ")}&modules=${f.to!.join(",")}`);
			if (r.ok) setHits(await r.json());
		}, 150);
		return () => clearTimeout(t);
	}, [q, open, f.to]);
	useEffect(() => {
		if (!open) return;
		const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
		document.addEventListener("mousedown", onDown);
		return () => document.removeEventListener("mousedown", onDown);
	}, [open]);
	if (cur && !open)
		return (
			<div className="fin lk">
				<Icon name={MODULES[cur.module].icon} />
				<span className="ell">{cur.name}</span>
				<button type="button" onClick={() => onChange(null)} aria-label="Clear">
					<Icon name="close" />
				</button>
			</div>
		);
	return (
		<div className="rel" ref={ref}>
			<input className="fin" placeholder={`Search ${f.to!.map((m) => MODULES[m].name.toLowerCase()).join(", ")}`} value={q} autoFocus={autoFocus} onFocus={() => setOpen(true)} onChange={(e) => (setQ(e.target.value), setOpen(true))} />
			{open ? (
				<div className="menu" style={{ width: "100%" }}>
					{hits.length ? (
						hits.map((h) => (
							<button
								key={h.id}
								type="button"
								onClick={() => {
									onChange(h.id, { name: h.name, module: h.module });
									setOpen(false);
									setQ("");
								}}
							>
								<Icon name={MODULES[h.module].icon} style={{ color: "var(--muted)" }} />
								<span className="ell">{h.name}</span>
								{h.sub ? <span className="msub">{h.sub}</span> : null}
							</button>
						))
					) : (
						<div className="mnone">{q ? "No matches" : "Type to search"}</div>
					)}
				</div>
			) : null}
		</div>
	);
}

/** Editor for one field. Text-like inputs commit on Enter; Escape cancels (handled by the caller via onKey). */
export function FieldInput({
	f,
	value,
	labels,
	onChange,
	autoFocus,
	onKey,
	invalid,
}: {
	f: Field;
	value: unknown;
	labels: Labels;
	onChange: (v: string | number | null, label?: { name: string; module: ModuleKey }) => void;
	autoFocus?: boolean;
	onKey?: (e: React.KeyboardEvent) => void;
	invalid?: boolean;
}) {
	const v = value === null || value === undefined ? "" : String(value);
	const cls = `fin ${invalid ? "err" : ""}`;
	switch (f.type) {
		case "tags":
			return <TagInput value={value} autoFocus={autoFocus} onChange={(x) => onChange(x)} />;
		case "select":
			return (
				<select className={cls} value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value || null)}>
					<option value="">-None-</option>
					{f.options!.map((o) => (
						<option key={o.v} value={o.v}>
							{o.v}
						</option>
					))}
				</select>
			);
		case "textarea":
			return <textarea className={cls} value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value)} rows={f.key === "body" ? 10 : 4} />;
		case "lookup":
			return <LookupInput f={f} value={value} labels={labels} autoFocus={autoFocus} onChange={(id, l) => onChange(id, l)} />;
		case "date":
			return <input className={cls} type="date" value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value || null)} />;
		case "datetime":
			return <input className={cls} type="datetime-local" value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value || null)} />;
		case "number":
		case "currency":
			return (
				<div className="fin-wrap">
					{f.type === "currency" ? <span className="pre">$</span> : null}
					<input className={`${cls} ${f.type === "currency" ? "padl" : ""}`} type="number" step="any" value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
				</div>
			);
		default:
			return <input className={cls} type={f.type === "email" ? "email" : f.type === "url" ? "url" : f.type === "phone" ? "tel" : "text"} value={v} autoFocus={autoFocus} onKeyDown={onKey} onChange={(e) => onChange(e.target.value)} />;
	}
}

export async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; data: T; errors: string[] }> {
	const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
	const data = r.status === 204 ? (null as T) : ((await r.json().catch(() => null)) as T);
	const errors = (data as { errors?: string[] } | null)?.errors ?? (r.ok ? [] : [`Request failed (${r.status})`]);
	return { ok: r.ok && !errors.length, data, errors };
}
