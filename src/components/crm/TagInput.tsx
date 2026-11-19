// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { useEffect, useRef, useState } from "react";
import { joinTags, LEAD_TAGS, splitTags } from "@/lib/crmTypes";
import { Ms } from "@/components/Ms";

/** Tag editor: chips plus a box that suggests known tags. Enter adds what's typed, so a new tag needs no setup. */
export function TagInput({ value, onChange, autoFocus }: { value: unknown; onChange: (v: string | null) => void; autoFocus?: boolean }) {
	const tags = splitTags(value);
	const [q, setQ] = useState("");
	const [open, setOpen] = useState(false);
	const [known, setKnown] = useState<string[]>(LEAD_TAGS);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const on = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
		document.addEventListener("mousedown", on);
		return () => document.removeEventListener("mousedown", on);
	}, [open]);
	useEffect(() => {
		void fetch("/api/crm/tags")
			.then((r) => (r.ok ? r.json() : null))
			.then((j: { tags: string[] } | null) => j && setKnown(j.tags))
			.catch(() => {});
	}, []);
	const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
	const add = (t: string) => {
		if (t.trim() && !has(t)) onChange(joinTags([...tags, t.trim()]));
		setQ("");
	};
	const hits = known.filter((t) => !has(t) && t.toLowerCase().includes(q.trim().toLowerCase()));
	return (
		<div className="tagin rel" ref={ref}>
			{tags.map((t) => (
				<span key={t} className="tagc">
					{t}
					<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(joinTags(tags.filter((x) => x !== t)) || null)}>
						<Ms name="close" />
					</button>
				</span>
			))}
			<input
				placeholder={tags.length ? "" : "Add a tag"}
				value={q}
				autoFocus={autoFocus}
				onFocus={() => setOpen(true)}
				onChange={(e) => (setQ(e.target.value), setOpen(true))}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === ",") {
						e.preventDefault();
						e.stopPropagation();
						add(q);
					}
					if (e.key === "Backspace" && !q && tags.length) onChange(joinTags(tags.slice(0, -1)) || null);
					if (e.key === "Escape" && open) {
						e.stopPropagation();
						setOpen(false);
					}
				}}
			/>
			{open && (hits.length || q.trim()) ? (
				<div className="menu" style={{ width: "100%", top: "100%" }}>
					{hits.slice(0, 12).map((t) => (
						<button key={t} type="button" onClick={() => add(t)}>
							{t}
						</button>
					))}
					{q.trim() && !known.some((t) => t.toLowerCase() === q.trim().toLowerCase()) ? (
						<button type="button" onClick={() => add(q)}>
							Add &quot;{q.trim()}&quot;
						</button>
					) : null}
				</div>
			) : null}
		</div>
	);
}
