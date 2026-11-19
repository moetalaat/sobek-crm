// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

// The pages scroll inside panels (a table body, each board column), which the browser's own scroll restoration doesn't
// cover. This remembers every panel's position per URL and puts it back when you return to a page: the browser back
// button, an in-app back button, or a link to the page you just came from. Opening a page fresh starts at the top.

type Pos = Record<string, { t: number; l: number }>;
const mem = new Map<string, Pos>();
let restoreNext = false;
/** Call just before navigating back in-app. */
export const restoreOnNextNav = () => {
	restoreNext = true;
};

const rootEl = () => document.querySelector<HTMLElement>(".crm-main") ?? document.querySelector<HTMLElement>("main");

/** A panel's address inside the page: child positions from the root, stable between visits. */
function pathOf(el: Element, root: Element): string | null {
	const parts: number[] = [];
	let cur: Element | null = el;
	while (cur && cur !== root) {
		const parent: Element | null = cur.parentElement;
		if (!parent) return null;
		parts.unshift([...parent.children].indexOf(cur));
		cur = parent;
	}
	return cur ? parts.join(">") : null;
}
function atPath(path: string, root: Element): HTMLElement | null {
	let cur: Element | undefined = root;
	if (path) for (const i of path.split(">")) cur = cur?.children[Number(i)];
	return (cur as HTMLElement | undefined) ?? null;
}

export function ScrollMemory() {
	const pathname = usePathname();
	const sp = useSearchParams();
	const url = pathname + (sp.size ? `?${sp}` : "");
	const cur = useRef(url);
	const prev = useRef<string | null>(null);
	const pausedUntil = useRef(0);

	useEffect(() => {
		const onScroll = (e: Event) => {
			if (Date.now() < pausedUntil.current) return;
			const t = e.target;
			const root = rootEl();
			if (!(t instanceof HTMLElement) || !root || !(t === root || root.contains(t))) return;
			const path = pathOf(t, root);
			if (path === null) return;
			const saved = mem.get(cur.current) ?? {};
			saved[path] = { t: t.scrollTop, l: t.scrollLeft };
			mem.set(cur.current, saved);
		};
		const onPop = () => {
			restoreNext = true;
		};
		document.addEventListener("scroll", onScroll, true);
		window.addEventListener("popstate", onPop);
		return () => {
			document.removeEventListener("scroll", onScroll, true);
			window.removeEventListener("popstate", onPop);
		};
	}, []);

	useEffect(() => {
		const from = cur.current;
		if (from === url) return;
		const back = restoreNext || url === prev.current;
		restoreNext = false;
		prev.current = from;
		cur.current = url;
		// Nothing a page does while it settles should overwrite what was saved.
		pausedUntil.current = Date.now() + 400;
		const saved = back ? mem.get(url) : null;
		if (!saved) return;
		const until = Date.now() + 2500;
		pausedUntil.current = until;
		let frame = 0;
		const apply = () => {
			const root = rootEl();
			let done = !!root;
			if (root)
				for (const [path, pos] of Object.entries(saved)) {
					const el = atPath(path, root);
					if (!el) {
						done = false;
						continue;
					}
					el.scrollTop = pos.t;
					el.scrollLeft = pos.l;
					// Content may still be loading: keep trying until the panel is tall enough.
					if (Math.abs(el.scrollTop - pos.t) > 2 || Math.abs(el.scrollLeft - pos.l) > 2) done = false;
				}
			if (done || Date.now() > until) {
				pausedUntil.current = Date.now() + 100;
				return;
			}
			frame = requestAnimationFrame(apply);
		};
		frame = requestAnimationFrame(apply);
		return () => cancelAnimationFrame(frame);
	}, [url]);

	return null;
}
