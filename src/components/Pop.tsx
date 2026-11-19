// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { useEffect, useRef, useState } from "react";

/** Anchor + absolutely positioned menu that closes on outside click or Escape. */
export function Pop({ trigger, children, className = "rel", align }: { trigger: (open: () => void) => React.ReactNode; children: (close: () => void) => React.ReactNode; className?: string; align?: "right" }) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const onDown = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				setOpen(false);
			}
		};
		document.addEventListener("mousedown", onDown);
		document.addEventListener("keydown", onKey, true);
		return () => {
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("keydown", onKey, true);
		};
	}, [open]);
	return (
		<div className={className} ref={ref} onClick={(e) => e.stopPropagation()}>
			{trigger(() => setOpen((o) => !o))}
			{open ? (
				<div className="menu" style={align === "right" ? { left: "auto", right: 0 } : undefined}>
					{children(() => setOpen(false))}
				</div>
			) : null}
		</div>
	);
}
