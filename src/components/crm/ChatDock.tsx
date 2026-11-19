// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/brand";
import { Icon } from "@/components/Icon";
import type { ProviderId } from "@/lib/agent/providers";
import { NoKey, pickProvider } from "./Assistant";
import { Composer, ProviderLine, ProviderPicker, Thread, useChat, type ProviderInfo } from "./chat";

// The floating chat on every CRM page: the same assistant as the Assistant page, which it hands off to (Open in
// full). It sends the open page along, so "this lead" means the record on screen. The last chat comes back after a
// reload (per browser).

const KEY = "crm-dock";

function remembered(): { open: boolean; chat: number | null } {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) || "null") as { open?: boolean; chat?: number | null } | null;
		return { open: !!v?.open, chat: typeof v?.chat === "number" ? v.chat : null };
	} catch {
		return { open: false, chat: null };
	}
}
function remember(v: { open: boolean; chat: number | null }) {
	try {
		localStorage.setItem(KEY, JSON.stringify(v));
	} catch {}
}

export function ChatDock({ providers, current, ready }: { providers: ProviderInfo[]; current: ProviderId; ready: boolean }) {
	const path = usePathname();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const pathRef = useRef(path);
	pathRef.current = path;
	const log = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLElement>(null);
	const c = useChat({ chat: null, items: [] }, { page: () => pathRef.current, onChat: (m) => remember({ open: true, chat: m.id }), onDone: () => router.refresh() });

	useEffect(() => {
		const r = remembered();
		// On a phone the chat fills the screen, so it starts closed on every page.
		setOpen(r.open && window.innerWidth >= 768);
		if (r.chat) void c.load(r.chat).then((ok) => ok || remember({ open: r.open, chat: null }));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	useEffect(() => {
		log.current?.scrollTo({ top: log.current.scrollHeight });
	}, [c.items, c.live, open]);
	useEffect(() => {
		if (open) panel.current?.querySelector<HTMLTextAreaElement>("[data-chat-input]")?.focus();
	}, [open]);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && open && panel.current?.contains(document.activeElement)) show(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const show = (v: boolean) => {
		setOpen(v);
		remember({ open: v, chat: c.chat?.id ?? null });
	};
	const fresh = () => {
		c.reset();
		remember({ open: true, chat: null });
		panel.current?.querySelector<HTMLTextAreaElement>("[data-chat-input]")?.focus();
	};

	// The Assistant page is this chat at full size.
	if (path === "/crm/assistant") return null;
	const shown = c.chat?.provider ?? current;
	const list = c.chat ? providers.map((p) => (p.id === c.chat!.provider ? { ...p, model: c.chat!.model || p.model } : p)) : providers;
	// Only providers with a key: several get a switcher, one is shown as it is.
	const keyed = list.filter((p) => p.keyed || (c.chat && p.id === c.chat.provider));

	return (
		<div className={`dock ${open ? "open" : ""}`}>
			<section className="dock-panel" ref={panel} role="dialog" aria-label={BRAND.agent} aria-hidden={!open} inert={!open}>
				<header className="dock-head">
					<div className="dock-title">
						<strong>{BRAND.agent}</strong>
						{keyed.length > 1 ? (
							<ProviderPicker
								line
								providers={keyed}
								current={shown}
								onPick={async (id) => {
									await pickProvider(id);
									if (c.chat) fresh();
									router.refresh();
								}}
							/>
						) : keyed.length === 1 ? (
							<ProviderLine p={keyed[0]} />
						) : null}
					</div>
					<button className="ib sm" onClick={fresh} disabled={!c.chat && !c.items.length} aria-label="New chat" title="New chat">
						<Icon name="edit_square" />
					</button>
					<Link className="ib sm" href={c.chat ? `/crm/assistant?chat=${c.chat.id}` : "/crm/assistant"} aria-label="Open in full" title="Open in full">
						<Icon name="open_in_full" />
					</Link>
					<button className="ib sm" onClick={() => show(false)} aria-label="Close" title="Close (Esc)">
						<Icon name="close" />
					</button>
				</header>
				<div className="dock-log" ref={log} aria-live="polite">
					{c.items.length || c.live ? <Thread items={c.items} live={c.live} error={c.error} /> : ready ? <p className="dock-hi">How can I help?</p> : null}
				</div>
				<div className="dock-comp">{ready ? <Composer busy={c.busy} onSend={(t) => void c.send(t)} onStop={c.stop} placeholder={`Message ${BRAND.agent}`} /> : <NoKey />}</div>
			</section>
			<button className="dock-fab" onClick={() => show(true)} aria-label={`Chat with ${BRAND.agent}`} title={`Chat with ${BRAND.agent}`} aria-expanded={open}>
				<Icon name="chat" />
			</button>
		</div>
	);
}
