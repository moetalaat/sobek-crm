// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Icon } from "@/components/Icon";
import { TOOL_LABELS, type Item, type Part } from "@/lib/agent/display";
import { modelLabel, type ProviderId } from "@/lib/agent/providers";

// What the assistant page and the floating chat share: provider marks and picker, message rendering, and the
// streaming hook that talks to /api/assistant.

export type ProviderInfo = { id: ProviderId; name: string; mark: string; mono: boolean; env: string; keysUrl: string; keyed: boolean; model: string };
export type ChatMeta = { id: number; title: string; provider: ProviderId; model: string; updatedAt: number };
type Ev = { type: "text"; text: string } | { type: "tool"; name: string } | { type: "error"; message: string } | { type: "chat"; chat: ChatMeta } | { type: "done" };

/** A provider's official mark. Single-colour marks take the text colour so they read in light and dark. */
export function Mark({ p, size = 16 }: { p: { mark: string; mono: boolean }; size?: number }) {
	if (p.mono) return <span className="pmark" style={{ width: size, height: size, WebkitMaskImage: `url(${p.mark})`, maskImage: `url(${p.mark})` }} aria-hidden />;
	return <img className="pmark" src={p.mark} alt="" width={size} height={size} />;
}

export function Md({ text }: { text: string }) {
	return (
		<div className="as-md">
			<ReactMarkdown
				remarkPlugins={[remarkGfm]}
				components={{
					a: ({ href, children }) =>
						href?.startsWith("/") ? (
							<Link href={href} className="ul">
								{children}
							</Link>
						) : (
							<a href={href} target="_blank" rel="noreferrer" className="ul">
								{children}
							</a>
						),
				}}
			>
				{text}
			</ReactMarkdown>
		</div>
	);
}

export function Parts({ parts, live }: { parts: Part[]; live?: boolean }) {
	return (
		<div className="as-a">
			{parts.map((p, i) =>
				p.kind === "text" ? (
					<Md key={i} text={p.text} />
				) : (
					<div key={i} className="as-tool">
						<Icon name={p.name.startsWith("web_") ? "travel_explore" : p.name.startsWith("intel_") ? "pin_drop" : "database"} />
						<span>{TOOL_LABELS[p.name] ?? p.name}</span>
						{p.detail ? <span className="muted ell">{p.detail}</span> : null}
					</div>
				),
			)}
			{live ? <span className="as-wait" aria-label="Working" /> : null}
		</div>
	);
}

export function Thread({ items, live, error }: { items: Item[]; live: Part[] | null; error?: string | null }) {
	return (
		<>
			{items.map((it, i) =>
				it.role === "user" ? (
					<div key={i} className="as-u">
						{it.text}
					</div>
				) : (
					<Parts key={i} parts={it.parts} />
				),
			)}
			{live ? <Parts parts={live} live /> : null}
			{error && !live ? (
				<p className="as-err" role="alert">
					<Icon name="error" />
					{error}
				</p>
			) : null}
		</>
	);
}

/** Pick the provider for new chats. In a chat on another provider, picking starts a new chat (onPick). */
/** The provider and model in use, as a small grey line (under the chat's title). */
export function ProviderLine({ p }: { p: ProviderInfo }) {
	return (
		<span className="pp-line">
			<Mark p={p} size={13} />
			<span className="ell">
				{p.name} · {modelLabel(p.model)}
			</span>
		</span>
	);
}

export function ProviderPicker({ providers, current, onPick, up, line }: { providers: ProviderInfo[]; current: ProviderId; onPick: (id: ProviderId) => void; up?: boolean; line?: boolean }) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
		const key = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), setOpen(false));
		document.addEventListener("mousedown", down);
		document.addEventListener("keydown", key, true);
		return () => {
			document.removeEventListener("mousedown", down);
			document.removeEventListener("keydown", key, true);
		};
	}, [open]);
	const p = providers.find((x) => x.id === current) ?? providers[0];
	return (
		<div className="rel pp" ref={ref}>
			<button className={line ? "pp-line pp-line-btn" : "pp-btn"} onClick={() => setOpen(!open)} aria-expanded={open} title="Switch provider">
				<Mark p={p} size={line ? 13 : 16} />
				<span className="ell">{line ? `${p.name} · ${modelLabel(p.model)}` : modelLabel(p.model)}</span>
				<Icon name="expand_more" />
			</button>
			{open ? (
				<div className={`menu pp-menu ${up ? "up" : ""}`}>
					{providers.map((x) => (
						<button
							key={x.id}
							className={x.id === current ? "hl" : ""}
							disabled={!x.keyed}
							onClick={() => {
								setOpen(false);
								if (x.id !== current) onPick(x.id);
							}}
							title={x.keyed ? x.model : `Add ${x.env} to .env`}
						>
							<Mark p={x} />
							<span className="ell">{x.name}</span>
							<span className="msub">{x.keyed ? modelLabel(x.model) : x.env}</span>
							{x.id === current ? <Icon name="check" /> : null}
						</button>
					))}
					<Link className="pp-set" href="/crm/settings?tab=assistant" onClick={() => setOpen(false)}>
						<Icon name="tune" />
						Models and keys
					</Link>
				</div>
			) : null}
		</div>
	);
}

/** One conversation with /api/assistant: the shown items, the reply being streamed, send and stop. */
export function useChat(init: { chat: ChatMeta | null; items: Item[] }, opts: { page?: () => string | undefined; onChat?: (c: ChatMeta) => void; onDone?: () => void } = {}) {
	const [chat, setChat] = useState<ChatMeta | null>(init.chat);
	const [items, setItems] = useState<Item[]>(init.items);
	const [live, setLive] = useState<Part[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const abort = useRef<AbortController | null>(null);
	useEffect(() => () => abort.current?.abort(), []);

	const load = async (id: number) => {
		const r = await fetch(`/api/assistant/chats/${id}`);
		if (!r.ok) return false;
		const j = (await r.json()) as { chat: ChatMeta; items: Item[] };
		setChat(j.chat);
		setItems(j.items);
		return true;
	};

	const reset = () => {
		abort.current?.abort();
		setChat(null);
		setItems([]);
		setLive(null);
		setError(null);
	};

	const send = async (text: string) => {
		const msg = text.trim();
		if (!msg || live) return;
		setItems((xs) => [...xs, { role: "user", text: msg }]);
		setError(null);
		setLive([]);
		const ctrl = new AbortController();
		abort.current = ctrl;
		let cid = chat?.id ?? null;
		let failed: string | null = null;
		try {
			const res = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chatId: cid, text: msg, page: opts.page?.() }), signal: ctrl.signal });
			if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
			const reader = res.body.getReader();
			const dec = new TextDecoder();
			let buf = "";
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				buf += dec.decode(value, { stream: true });
				let i: number;
				while ((i = buf.indexOf("\n\n")) >= 0) {
					const line = buf.slice(0, i).replace(/^data: /, "");
					buf = buf.slice(i + 2);
					if (!line) continue;
					const e = JSON.parse(line) as Ev;
					if (e.type === "chat") {
						cid = e.chat.id;
						setChat(e.chat);
						opts.onChat?.(e.chat);
					} else if (e.type === "text")
						setLive((ps) => {
							const xs = [...(ps ?? [])];
							const last = xs[xs.length - 1];
							if (last?.kind === "text") xs[xs.length - 1] = { kind: "text", text: last.text + e.text };
							else xs.push({ kind: "text", text: e.text });
							return xs;
						});
					else if (e.type === "tool") setLive((ps) => [...(ps ?? []), { kind: "tool", name: e.name }]);
					else if (e.type === "error") failed = e.message;
				}
			}
		} catch (e) {
			if (!ctrl.signal.aborted) failed = e instanceof Error ? e.message : "Something went wrong";
		}
		abort.current = null;
		if (cid) await load(cid);
		setLive(null);
		setError(failed);
		opts.onDone?.();
	};

	return { chat, items, live, error, busy: !!live, send, stop: () => abort.current?.abort(), reset, load };
}

/** The message box: Enter sends, Shift+Enter breaks the line; grows to 240px. */
export function Composer({ busy, onSend, onStop, placeholder, autoFocus }: { busy: boolean; onSend: (t: string) => void; onStop: () => void; placeholder: string; autoFocus?: boolean }) {
	const [text, setText] = useState("");
	const box = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		const t = box.current;
		if (!t) return;
		t.style.height = "auto";
		t.style.height = `${Math.min(t.scrollHeight, 200)}px`;
	}, [text]);
	const go = () => {
		if (!text.trim() || busy) return;
		onSend(text);
		setText("");
	};
	return (
		<div className="as-box">
			<textarea
				ref={box}
				rows={1}
				value={text}
				placeholder={placeholder}
				autoFocus={autoFocus}
				data-chat-input
				onChange={(e) => setText(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
						e.preventDefault();
						go();
					}
				}}
			/>
			{busy ? (
				<button className="ib" onClick={onStop} aria-label="Stop" title="Stop">
					<Icon name="stop" />
				</button>
			) : (
				<button className="ib send" onClick={go} disabled={!text.trim()} aria-label="Send" title="Send (Enter)">
					<Icon name="arrow_upward" />
				</button>
			)}
		</div>
	);
}
