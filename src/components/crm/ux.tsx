// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { restoreOnNextNav } from "@/components/ScrollMemory";
import { Icon } from "@/components/Icon";

// Small shared UX pieces for the CRM: in-app back, toasts, keyboard shortcuts, page titles.

// URLs visited inside the CRM since the last full load (with their query, so a list comes back on the same tab,
// view and filters). Back goes to the previous one, skipping create forms; with no history it uses the fallback.
const hist: string[] = [];
const path = (u: string) => u.split("?")[0];

export function NavTracker() {
	const p = usePathname();
	const sp = useSearchParams();
	useEffect(() => {
		const url = p + (sp.size ? `?${sp}` : "");
		const n = hist.length;
		if (hist[n - 1] === url) return;
		if (hist[n - 2] === url) hist.pop();
		else if (n && path(hist[n - 1]) === p) hist[n - 1] = url;
		else hist.push(url);
	}, [p, sp]);
	return null;
}

export function useBack(fallback: string) {
	const router = useRouter();
	return useCallback(() => {
		let i = hist.length - 2;
		while (i >= 0 && /\/new$/.test(path(hist[i]))) i--;
		if (i >= 0) {
			hist.length = i + 2;
			restoreOnNextNav();
			router.push(hist[i]);
		} else router.push(fallback);
	}, [router, fallback]);
}

export function toast(text: string) {
	window.dispatchEvent(new CustomEvent("crm-toast", { detail: text }));
}

export function Toaster() {
	const [items, setItems] = useState<{ id: number; text: string }[]>([]);
	useEffect(() => {
		const on = (e: Event) => {
			const id = Date.now() + Math.random();
			setItems((xs) => [...xs, { id, text: (e as CustomEvent<string>).detail }]);
			setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 2600);
		};
		window.addEventListener("crm-toast", on);
		return () => window.removeEventListener("crm-toast", on);
	}, []);
	if (!items.length) return null;
	return (
		<div className="toasts" role="status">
			{items.map((t) => (
				<div key={t.id} className="toast">
					<Icon name="check" />
					{t.text}
				</div>
			))}
		</div>
	);
}

const typing = (e: KeyboardEvent) => {
	const el = e.target as HTMLElement | null;
	return !!el?.closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey;
};

/** Single-key shortcuts that stay quiet while typing or while a dialog is open. */
export function useKeys(map: Record<string, () => void>) {
	useEffect(() => {
		const on = (e: KeyboardEvent) => {
			if (typing(e) && e.key !== "Escape") return;
			if (e.key === "Escape" && (document.querySelector(".modal, .menu, .pop") || (e.target as HTMLElement | null)?.closest("input, textarea, select"))) return;
			if (e.key !== "Escape" && document.querySelector(".modal")) return;
			const f = map[e.key];
			if (f) {
				e.preventDefault();
				f();
			}
		};
		window.addEventListener("keydown", on);
		return () => window.removeEventListener("keydown", on);
	}, [map]);
}

/** A destructive action behind a confirm dialog. */
export function Confirm({ title, action, onConfirm, onClose }: { title: string; action: string; onConfirm: () => void | Promise<void>; onClose: () => void }) {
	const [busy, setBusy] = useState(false);
	useEffect(() => {
		const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		window.addEventListener("keydown", on);
		return () => window.removeEventListener("keydown", on);
	}, [onClose]);
	return (
		<>
			<div className="scrim" onClick={onClose} />
			<div className="modal conf" role="dialog" aria-modal="true">
				<h3>{title}</h3>
				<div className="mf">
					<button className="btn" onClick={onClose} autoFocus>
						Cancel
					</button>
					<button
						className="btn danger"
						disabled={busy}
						onClick={async () => {
							setBusy(true);
							await onConfirm();
							setBusy(false);
						}}
					>
						{action}
					</button>
				</div>
			</div>
		</>
	);
}
