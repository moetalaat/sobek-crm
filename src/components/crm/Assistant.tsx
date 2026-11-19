// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/brand";
import { Icon } from "@/components/Icon";
import type { Item } from "@/lib/agent/display";
import type { ProviderId } from "@/lib/agent/providers";
import { Composer, Mark, ProviderPicker, Thread, useChat, type ChatMeta, type ProviderInfo } from "./chat";
import { Confirm } from "./ux";

export async function pickProvider(id: ProviderId) {
	await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assistant: { provider: id } }) });
}

/** The keys are missing: say which file, and where else to chat. */
export function NoKey() {
	return (
		<div className="as-off">
			<span>Add an API key to .env and restart the app.</span>
			<Link className="ul" href="/crm/settings?tab=assistant">
				Models and keys
			</Link>
		</div>
	);
}

export function Assistant({ chats: chats0, chat, initial, ready, providers, current }: { chats: ChatMeta[]; chat: ChatMeta | null; initial: Item[]; ready: boolean; providers: ProviderInfo[]; current: ProviderId }) {
	const router = useRouter();
	const [chats, setChats] = useState(chats0);
	const [drop, setDrop] = useState<ChatMeta | null>(null);
	const end = useRef<HTMLDivElement>(null);
	const c = useChat(
		{ chat, items: initial },
		{
			onChat: (m) => {
				setChats((cs) => [m, ...cs]);
				window.history.replaceState(null, "", `/crm/assistant?chat=${m.id}`);
			},
			onDone: () => router.refresh(),
		},
	);
	useEffect(() => setChats(chats0), [chats0]);
	useEffect(() => {
		end.current?.scrollIntoView({ block: "end" });
	}, [c.items, c.live]);
	const shown = c.chat?.provider ?? current;
	const byId = (id: ProviderId) => providers.find((p) => p.id === id) ?? providers[0];

	return (
		<div className="as">
			<aside className="as-list">
				<Link className="btn sm as-new" href="/crm/assistant">
					<Icon name="add" />
					New chat
				</Link>
				<div className="as-chats">
					{chats.map((x) => (
						<div key={x.id} className={`as-c ${x.id === c.chat?.id ? "on" : ""}`}>
							<Mark p={byId(x.provider)} size={14} />
							<Link href={`/crm/assistant?chat=${x.id}`} className="ell">
								{x.title}
							</Link>
							<button className="ib sm" onClick={() => setDrop(x)} aria-label="Delete chat" title="Delete chat">
								<Icon name="delete" />
							</button>
						</div>
					))}
				</div>
			</aside>
			<div className="as-main">
				<div className="lv-head">
					<h2>
						<Icon name="chat" />
						Assistant
					</h2>
					{/* Narrow screens hide the chat list; this picks a chat instead. */}
					<select className="fin as-pick" aria-label="Chats" value={c.chat?.id ?? ""} onChange={(e) => router.push(e.target.value ? `/crm/assistant?chat=${e.target.value}` : "/crm/assistant")}>
						<option value="">New chat</option>
						{chats.map((x) => (
							<option key={x.id} value={x.id}>
								{x.title}
							</option>
						))}
					</select>
					<div className="grow" />
					{ready ? (
						<ProviderPicker
							providers={c.chat ? providers.map((p) => (p.id === c.chat!.provider ? { ...p, model: c.chat!.model || p.model } : p)) : providers}
							current={shown}
							onPick={async (id) => {
								await pickProvider(id);
								if (c.chat) router.push("/crm/assistant");
								else router.refresh();
							}}
						/>
					) : null}
				</div>
				<div className="as-scroll">
					<div className="as-thread">
						<Thread items={c.items} live={c.live} error={c.error} />
						<div ref={end} />
					</div>
				</div>
				<div className="as-comp">{ready ? <Composer busy={c.busy} onSend={(t) => void c.send(t)} onStop={c.stop} placeholder={`Message ${BRAND.agent}`} autoFocus /> : <NoKey />}</div>
			</div>
			{drop ? (
				<Confirm
					title={`Delete "${drop.title}"?`}
					action="Delete"
					onClose={() => setDrop(null)}
					onConfirm={async () => {
						await fetch(`/api/assistant/chats/${drop.id}`, { method: "DELETE" });
						setChats((cs) => cs.filter((x) => x.id !== drop.id));
						setDrop(null);
						if (drop.id === c.chat?.id) router.push("/crm/assistant");
					}}
				/>
			) : null}
		</div>
	);
}
