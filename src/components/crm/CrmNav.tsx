// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@/lib/crmTypes";
import { Icon } from "@/components/Icon";
import { BRAND } from "@/brand";
import { isSobek, Logo } from "@/components/Logo";
import { Tile } from "@/components/Tile";

type Hit = { id: number; name: string; module: ModuleKey; sub: string };

export function CrmSearch() {
	const [q, setQ] = useState("");
	const [hits, setHits] = useState<Hit[] | null>(null);
	const [i, setI] = useState(0);
	const router = useRouter();
	const ref = useRef<HTMLDivElement>(null);
	const box = useRef<HTMLInputElement>(null);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				box.current?.focus();
				box.current?.select();
			}
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);
	useEffect(() => {
		if (!q.trim()) return setHits(null);
		const t = setTimeout(async () => {
			const r = await fetch(`/api/crm/search?q=${encodeURIComponent(q)}`);
			if (r.ok) {
				setHits(await r.json());
				setI(0);
			}
		}, 150);
		return () => clearTimeout(t);
	}, [q]);
	useEffect(() => {
		const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setHits(null);
		document.addEventListener("mousedown", onDown);
		return () => document.removeEventListener("mousedown", onDown);
	}, []);
	const go = (h: Hit) => {
		setQ("");
		setHits(null);
		router.push(`/crm/${h.module}/${h.id}`);
	};
	return (
		<div className="rel csearch" ref={ref}>
			<label className="search">
				<Icon name="search" />
				<input
					ref={box}
					placeholder="Search leads, contacts, accounts, deals"
					value={q}
					onChange={(e) => setQ(e.target.value)}
					onKeyDown={(e) => {
						if (!hits?.length) return;
						if (e.key === "ArrowDown" || e.key === "ArrowUp") {
							e.preventDefault();
							setI((i + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
						}
						if (e.key === "Enter") go(hits[i]);
						if (e.key === "Escape") setHits(null);
					}}
				/>
				<kbd>Ctrl K</kbd>
			</label>
			{hits ? (
				<div className="menu" style={{ width: "100%" }}>
					{hits.length ? (
						hits.map((h, k) => (
							<button key={h.id} className={k === i ? "hl" : ""} onClick={() => go(h)} onMouseEnter={() => setI(k)}>
								<Icon name={MODULES[h.module].icon} style={{ color: "var(--muted)" }} />
								<span className="ell">{h.name}</span>
								<span className="msub">{h.sub || MODULES[h.module].single}</span>
							</button>
						))
					) : (
						<div className="mnone">No matches</div>
					)}
				</div>
			) : null}
		</div>
	);
}

/** Collapse or open the sidebar, by screen size: on a phone it slides in over the page (.nav-open); on a tablet
 *  the icon rail opens for this visit (.expand); from 1100px it switches to the icon rail and back (.rail, kept in a
 *  cookie so a reload shows it the same way without a flash). CSS does the rest from the class on .crm. */
export function toggleRail(force?: "close") {
	const el = document.querySelector(".crm");
	if (!el) return;
	const w = window.innerWidth;
	if (w < 768) el.classList.toggle("nav-open", force === "close" ? false : undefined);
	else if (w < 1100) el.classList.toggle("expand", force === "close" ? false : undefined);
	else if (force !== "close") {
		const rail = el.classList.toggle("rail");
		document.cookie = `crm_rail=${rail ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
	}
}

export function RailToggle({ className = "" }: { className?: string }) {
	return (
		<button className={`ib rail-tg ${className}`} onClick={() => toggleRail()} aria-label="Collapse or expand the menu" title="Collapse or expand the menu (Ctrl+B)">
			<Icon name="left_panel_close" className="rt-close" />
			<Icon name="left_panel_open" className="rt-open" />
			<Icon name="menu" className="rt-menu" />
		</button>
	);
}

type Tip = { text: string; top: number } | null;

export function CrmNav({ counts, niches, niche }: { counts: Record<ModuleKey, number>; niches: string[]; niche: string | null }) {
	const path = usePathname();
	const router = useRouter();
	const [tip, setTip] = useState<Tip>(null);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
				e.preventDefault();
				toggleRail();
				setTip(null);
			}
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);
	// A page change or Escape closes the phone menu (and a tablet's opened rail).
	useEffect(() => {
		setTip(null);
		toggleRail("close");
	}, [path]);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && document.querySelector(".crm.nav-open, .crm.expand") && toggleRail("close");
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);
	const groups = ["Sales", "Activities", "Outreach"] as const;
	const on = (href: string) => (href === "/crm" ? path === "/crm" : path === href || path.startsWith(href + "/"));
	// On the rail the labels are hidden: show the one under the pointer beside the rail.
	const hover = (text: string) => ({
		onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
			if (window.innerWidth < 768 || !(document.querySelector(".crm.rail") || (window.innerWidth < 1100 && !document.querySelector(".crm.expand")))) return;
			const r = e.currentTarget.getBoundingClientRect();
			setTip({ text, top: r.top + r.height / 2 });
		},
		onMouseLeave: () => setTip(null),
		"aria-label": text,
	});
	const item = (href: string, icon: string, label: string, count?: number) => (
		<Link key={href} href={href} className={`it ${on(href) ? "on" : ""}`} {...hover(label)}>
			<Icon name={icon} />
			<span className="lbl">{label}</span>
			{count !== undefined ? <span className="c">{count || ""}</span> : null}
		</Link>
	);
	return (
		<>
		<div className="nav-scrim" onClick={() => toggleRail("close")} aria-hidden />
		<aside className="tside crm-nav">
			<div className="crm-brand">
				<Link href="/crm" className="brand-full" aria-label={BRAND.name}>
					<Logo size={16} />
				</Link>
				<Link href="/crm" className="brand-s" {...hover(BRAND.name)}>
					{isSobek() ? <Tile size={32} /> : BRAND.name.slice(0, 1).toUpperCase()}
				</Link>
				<RailToggle className="nav-tg" />
			</div>
			{niches.length ? (
				<label className="crm-niche">
					<Icon name="sell" />
					<select
						value={niche ?? ""}
						aria-label="Niche"
						onChange={(e) => {
							document.cookie = `crm_niche=${encodeURIComponent(e.target.value)}; path=/; max-age=31536000; samesite=lax`;
							router.refresh();
						}}
					>
						<option value="">All niches</option>
						{niches.map((n) => (
							<option key={n} value={n}>
								{n}
							</option>
						))}
					</select>
					<Icon name="expand_more" />
				</label>
			) : null}
			{item("/crm", "home", "Home")}
			{item("/crm/pipeline", "view_kanban", "Pipeline")}
			{item("/crm/activity", "history", "Activity")}
			{item("/crm/assistant", "chat", "Assistant")}
			<div className="gl">
				<span className="lbl">Prospecting</span>
			</div>
			{item("/crm/find", "pin_drop", "Find businesses")}
			{groups.map((g) => (
				<div key={g}>
					<div className="gl">
						<span className="lbl">{g}</span>
					</div>
					{MODULE_KEYS.filter((m) => MODULES[m].group === g).map((m) => item(`/crm/${m}`, MODULES[m].icon, MODULES[m].name, counts[m]))}
				</div>
			))}
			<div className="gl" />
			{item("/crm/settings", "settings", "Settings")}
			{tip ? (
				<div className="rail-tip" style={{ top: tip.top }} role="tooltip">
					{tip.text}
				</div>
			) : null}
		</aside>
		</>
	);
}
