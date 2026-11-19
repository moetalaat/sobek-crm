// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND } from "@/brand";
import { Icon } from "@/components/Icon";
import { ANTHROPIC_MODELS, type ProviderId } from "@/lib/agent/providers";
import { copyText } from "@/lib/copyText";
import { Mark, type ProviderInfo } from "./chat";
import { api } from "./fields";
import { Confirm, toast } from "./ux";

type Tab = "connect" | "profile" | "playbook" | "pitch" | "assistant" | "brand";
type GuideKey = "profile" | "playbook" | "pitch";
export type SettingsData = {
	tab: Tab;
	publicUrl: string | null;
	base: string;
	local: boolean;
	apiToken: string | null;
	connections: { id: string; name: string; connected: number; lastUsed: number | null }[];
	worker: { seen: number | null; queued: number };
	guide: Record<GuideKey, { text: string; custom: boolean }>;
	profileBlank: boolean;
	assistant: { provider: ProviderId; effort: string; web: boolean; providers: ProviderInfo[]; efforts: string[] };
	brand: [string, string, string][];
};

const TABS: [Tab, string][] = [
	["connect", "Connect"],
	["profile", "Profile"],
	["playbook", "Playbook"],
	["pitch", "Pitch rules"],
	["assistant", "Assistant"],
	["brand", "Brand"],
];

const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function Steps({ items }: { items: React.ReactNode[] }) {
	return (
		<ol className="set-steps">
			{items.map((x, i) => (
				<li key={i}>{x}</li>
			))}
		</ol>
	);
}

type Client = { name: string; mark: { mark: string; mono: boolean }; hosted?: boolean; where: string; config?: (url: string, slug: string) => string };

const json = (o: unknown) => JSON.stringify(o, null, 2);

/** The AI apps that connect over MCP. Hosted ones use OAuth (the URL, then Allow); the rest take the token URL. */
const CLIENTS: Client[] = [
	{ name: "Claude", mark: { mark: "/brands/claude.svg", mono: false }, hosted: true, where: `claude.ai, Settings, Connectors, Add custom connector. Paste this URL, then Connect and allow it with your ${BRAND.name} password.` },
	{ name: "ChatGPT", mark: { mark: "/brands/openai.svg", mono: true }, hosted: true, where: `ChatGPT, Settings, Apps, Advanced settings: turn on Developer mode, then Create app with this URL and OAuth, and allow it with your ${BRAND.name} password.` },
	{ name: "Claude Code", mark: { mark: "/brands/claudecode.svg", mono: false }, where: "In a terminal", config: (u, s) => `claude mcp add --transport http ${s} ${u}` },
	{ name: "Cursor", mark: { mark: "/brands/cursor.svg", mono: true }, where: "~/.cursor/mcp.json", config: (u, s) => json({ mcpServers: { [s]: { url: u } } }) },
	{ name: "VS Code", mark: { mark: "/brands/vscode.png", mono: false }, where: ".vscode/mcp.json, for GitHub Copilot", config: (u, s) => json({ servers: { [s]: { type: "http", url: u } } }) },
	{ name: "Windsurf", mark: { mark: "/brands/windsurf.svg", mono: true }, where: "~/.codeium/windsurf/mcp_config.json", config: (u, s) => json({ mcpServers: { [s]: { serverUrl: u } } }) },
	{ name: "Gemini CLI", mark: { mark: "/brands/geminicli.svg", mono: false }, where: "~/.gemini/settings.json", config: (u, s) => json({ mcpServers: { [s]: { httpUrl: u } } }) },
	{ name: "Other", mark: { mark: "/brands/mcp.svg", mono: true }, where: "Any app that takes a Streamable HTTP MCP server: add one with this URL." },
];

const clientMark = (name: string) => (/claude/i.test(name) ? CLIENTS[0].mark : /chatgpt|openai/i.test(name) ? CLIENTS[1].mark : /cursor/i.test(name) ? CLIENTS[3].mark : /code|copilot/i.test(name) ? CLIENTS[4].mark : CLIENTS[7].mark);

/** A value with a Copy button; `secret` is masked on screen (Copy still copies it whole). */
function Field({ value, secret, block }: { value: string; secret?: string | null; block?: boolean }) {
	const shown = secret ? value.split(secret).join("•".repeat(24)) : value;
	const copy = async () => toast((await copyText(value)) ? "Copied" : "Could not copy");
	if (block)
		return (
			<div className="cl-cfg">
				<pre>{shown}</pre>
				<button className="btn sm" onClick={copy}>
					<Icon name="content_copy" />
					Copy
				</button>
			</div>
		);
	return (
		<div className="cl-url">
			<span className="ell">{shown}</span>
			<button className="btn sm" onClick={copy}>
				<Icon name="content_copy" />
				Copy
			</button>
		</div>
	);
}

function Connect({ d }: { d: SettingsData }) {
	const router = useRouter();
	const [drop, setDrop] = useState<{ id: string; name: string } | null>(null);
	const [pick, setPick] = useState(CLIENTS[0].name);
	const [reveal, setReveal] = useState(false);
	const client = CLIENTS.find((c) => c.name === pick) ?? CLIENTS[0];
	const slug = BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "crm";
	const tokenUrl = d.apiToken ? `${d.base}/api/mcp/${d.apiToken}` : null;
	const secret = reveal ? null : d.apiToken;
	const workerOn = d.worker.seen && Date.now() - d.worker.seen < 120000;
	return (
		<div className="set-grid">
			<div className="set-main">
				<section className="card2 set-sec">
					<div className="card2-h">
						<h3>Connect an AI app</h3>
						<div className="grow" />
						{!client.hosted && tokenUrl ? (
							<button className="ib sm" onClick={() => setReveal(!reveal)} aria-label={reveal ? "Hide the token" : "Show the token"} title={reveal ? "Hide the token" : "Show the token"}>
								<Icon name={reveal ? "visibility_off" : "visibility"} />
							</button>
						) : null}
					</div>
					<div className="set-in cl">
						<div className="cl-seg" role="tablist">
							{CLIENTS.map((c) => (
								<button key={c.name} role="tab" aria-selected={c.name === pick} className={c.name === pick ? "on" : ""} onClick={() => setPick(c.name)}>
									<Mark p={c.mark} />
									{c.name}
								</button>
							))}
						</div>
						{client.hosted && d.local ? (
							<>
								<p>{client.name} reaches {BRAND.name} over the internet, so it needs a public HTTPS address first.</p>
								<Steps
									items={[
										<>
											Install cloudflared, then run
											<Field value={`cloudflared tunnel --url ${d.base}`} />
										</>,
										<>Set PUBLIC_URL in .env to the https address it prints, and restart the app.</>,
										<>Open this page at that address.</>,
									]}
								/>
							</>
						) : client.hosted ? (
							<>
								<p>{client.where}</p>
								<Field value={`${d.base}/mcp`} />
							</>
						) : tokenUrl ? (
							<>
								<p>{client.where}</p>
								{client.config ? <Field value={client.config(tokenUrl, slug)} secret={secret} block /> : <Field value={tokenUrl} secret={secret} />}
							</>
						) : (
							<p>Set API_TOKEN in .env (32 characters or more) and restart the app.</p>
						)}
					</div>
				</section>

				<section className="card2 set-sec">
					<div className="card2-h">
						<h3>Connected apps</h3>
						{d.connections.length ? <span className="card2-n">{d.connections.length}</span> : null}
					</div>
					{d.connections.length ? (
						<div className="set-rows">
							{d.connections.map((c) => (
								<div key={c.id} className="set-row">
									<Mark p={clientMark(c.name)} />
									<span className="strong ell">{c.name}</span>
									<span className="muted">Connected {fmt(c.connected)}</span>
									<span className="muted">{c.lastUsed ? `Last used ${fmt(c.lastUsed)}` : "Not used yet"}</span>
									<div className="grow" />
									<button className="btn sm" onClick={() => setDrop(c)}>
										Disconnect
									</button>
								</div>
							))}
						</div>
					) : (
						<p className="set-in muted">None yet</p>
					)}
				</section>
			</div>

			<div className="set-side">
				<section className="card2 set-sec">
					<div className="card2-h">
						<h3>Browser control</h3>
					</div>
					<div className="set-in">
						<p>Research means opening a lead&apos;s site, LinkedIn, reviews and rivals the way a customer would. Without a browser the assistant does CRM work and drafting only, and says which checks are still open.</p>
						<ul className="set-list">
							<li>
								<b>Claude:</b> the Claude in Chrome extension.
							</li>
							<li>
								<b>Claude Code:</b> <span className="set-code">claude --chrome</span>
							</li>
							<li>
								<b>Other apps:</b> a browser MCP server, such as Playwright MCP.
							</li>
							<li>
								<b>Built-in assistant:</b> reads pages, can&apos;t click or sign in.
							</li>
						</ul>
					</div>
				</section>

				<section className="card2 set-sec">
					<div className="card2-h">
						<h3>Browser worker</h3>
						<div className="grow" />
						<span className={`set-dot ${workerOn ? "on" : ""}`} />
						<span className="card2-n">{workerOn ? (d.worker.queued ? `Running, ${d.worker.queued} queued` : "Running") : d.worker.queued ? `Off, ${d.worker.queued} queued` : "Off"}</span>
					</div>
					<div className="set-in">
						<p>Maps searches, Google positions and LinkedIn people searches run in a Chrome window on this computer. Start it in the app folder:</p>
						<Field value="pnpm intel" />
					</div>
				</section>
			</div>
			{drop ? (
				<Confirm
					title={`Disconnect ${drop.name}?`}
					action="Disconnect"
					onClose={() => setDrop(null)}
					onConfirm={async () => {
						const r = await fetch(`/api/settings/connections/${encodeURIComponent(drop.id)}`, { method: "DELETE" });
						setDrop(null);
						toast(r.ok ? "Disconnected" : "Couldn't disconnect");
						router.refresh();
					}}
				/>
			) : null}
		</div>
	);
}

function GuideEditor({ k, initial }: { k: GuideKey; initial: { text: string; custom: boolean } }) {
	const router = useRouter();
	const [text, setText] = useState(initial.text);
	const [saved, setSaved] = useState(initial.text);
	const [busy, setBusy] = useState(false);
	const [reset, setReset] = useState(false);
	const save = async (t: string | null) => {
		setBusy(true);
		const r = await api("/api/settings", "POST", { guide: { key: k, text: t } });
		setBusy(false);
		if (!r.ok) return toast(r.errors[0] ?? "Couldn't save");
		toast(t === null ? "Reset to default" : "Saved");
		router.refresh();
		if (t !== null) setSaved(t);
	};
	return (
		<section className="card2 set-sec set-ed">
			<textarea className="fin" value={text} onChange={(e) => setText(e.target.value)} spellCheck onKeyDown={(e) => e.key === "s" && (e.metaKey || e.ctrlKey) && (e.preventDefault(), void save(text))} />
			<div className="set-bar">
				{initial.custom ? (
					<button className="btn sm" onClick={() => setReset(true)}>
						Reset to default
					</button>
				) : null}
				<div className="grow" />
				<button className="btn sm primary" disabled={busy || text === saved} onClick={() => void save(text)} title="Ctrl+S">
					Save
				</button>
			</div>
			{reset ? <Confirm title="Replace your text with the default?" action="Reset" onClose={() => setReset(false)} onConfirm={async () => (setReset(false), await save(null))} /> : null}
		</section>
	);
}

/** A provider's model: Anthropic's three in a list, the others typed with the ids their key can use suggested. */
function ModelField({ p, onSave }: { p: ProviderInfo; onSave: (id: string) => void }) {
	const [v, setV] = useState(p.model);
	const [ids, setIds] = useState<string[] | null>(null);
	useEffect(() => setV(p.model), [p.model]);
	if (p.id === "anthropic")
		return (
			<select className="fin pv-model" value={v} onChange={(e) => (setV(e.target.value), onSave(e.target.value))} aria-label={`${p.name} model`}>
				{ANTHROPIC_MODELS.map((m) => (
					<option key={m.id} value={m.id}>
						{m.label}
					</option>
				))}
			</select>
		);
	const list = `models-${p.id}`;
	const commit = () => v.trim() && v.trim() !== p.model && onSave(v.trim());
	return (
		<>
			<input
				className="fin pv-model"
				value={v}
				list={list}
				aria-label={`${p.name} model`}
				onChange={(e) => setV(e.target.value)}
				onFocus={async () => {
					if (ids) return;
					const r = await fetch(`/api/assistant/models?provider=${p.id}`);
					setIds(r.ok ? ((await r.json()) as { models: string[] }).models : []);
				}}
				onBlur={commit}
				onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.blur(), commit())}
			/>
			<datalist id={list}>
				{(ids ?? []).map((m) => (
					<option key={m} value={m} />
				))}
			</datalist>
		</>
	);
}

function Assistant({ a }: { a: SettingsData["assistant"] }) {
	const router = useRouter();
	const [s, setS] = useState({ provider: a.provider, effort: a.effort, web: a.web });
	const put = async (p: { provider?: string; model?: { provider: string; id: string }; effort?: string; web?: boolean }, msg?: string) => {
		setS((x) => ({ ...x, ...(p.provider ? { provider: p.provider as ProviderId } : {}), ...(p.effort ? { effort: p.effort } : {}), ...(p.web !== undefined ? { web: p.web } : {}) }));
		const r = await api("/api/settings", "POST", { assistant: p });
		if (!r.ok) return toast(r.errors[0] ?? "Couldn't save");
		if (msg) toast(msg);
		router.refresh();
	};
	return (
		<>
			<section className="card2 set-sec">
				<div className="card2-h">
					<h3>Providers</h3>
				</div>
				<div className="set-rows">
					{a.providers.map((p) => (
						<div key={p.id} className={`set-row pv ${p.keyed ? "" : "off"}`}>
							<Mark p={p} size={18} />
							<span className="strong pv-name">{p.name}</span>
							{p.keyed ? (
								<ModelField p={p} onSave={(id) => void put({ model: { provider: p.id, id } }, "Model saved")} />
							) : (
								<span className="muted pv-env">
									<span className="set-code">{p.env}</span>
									<a className="ul" href={p.keysUrl} target="_blank" rel="noreferrer">
										Get a key
									</a>
								</span>
							)}
							<div className="grow" />
							{p.keyed ? (
								s.provider === p.id ? (
									<span className="pv-on">
										<Icon name="check" />
										In use
									</span>
								) : (
									<button className="btn sm" onClick={() => void put({ provider: p.id })}>
										Use
									</button>
								)
							) : null}
						</div>
					))}
				</div>
			</section>
			<section className="card2 set-sec">
				<div className="set-in set-form">
					<div className="set-f">
						<label className="set-l">Effort (Anthropic)</label>
						<div className="seg">
							{a.efforts.map((e) => (
								<button key={e} className={s.effort === e ? "on" : ""} onClick={() => void put({ effort: e })}>
									{e === "xhigh" ? "Extra high" : e[0].toUpperCase() + e.slice(1)}
								</button>
							))}
						</div>
					</div>
					<label className="set-f set-chk">
						<input type="checkbox" checked={s.web} onChange={(e) => void put({ web: e.target.checked })} />
						Web access (search and page reading)
					</label>
				</div>
			</section>
		</>
	);
}

export function Settings({ d }: { d: SettingsData }) {
	const router = useRouter();
	const tab = d.tab;
	return (
		<div className="lv">
			<div className="lv-head">
				<h2>
					<Icon name="settings" />
					Settings
				</h2>
			</div>
			<div className="lv-tabs">
				{TABS.map(([k, label]) => (
					<button key={k} className={tab === k ? "on" : ""} onClick={() => router.replace(k === "connect" ? "/crm/settings" : `/crm/settings?tab=${k}`)}>
						{label}
						{k === "profile" && d.profileBlank ? <span className="set-dot warn" title="Not filled in" /> : null}
					</button>
				))}
			</div>
			<div className="set-body">
				{tab === "connect" ? <Connect d={d} /> : null}
				{tab === "profile" || tab === "playbook" || tab === "pitch" ? <GuideEditor key={tab} k={tab} initial={d.guide[tab]} /> : null}
				{tab === "assistant" ? <Assistant a={d.assistant} /> : null}
				{tab === "brand" ? (
					<section className="card2 set-sec">
						<div className="set-rows">
							{d.brand.map(([label, key, v]) => (
								<div key={key} className="set-row">
									<span className="set-k">{label}</span>
									<span className={v ? "strong ell" : "muted"}>{v || "Not set"}</span>
									<div className="grow" />
									<span className="muted">{key}</span>
								</div>
							))}
						</div>
						<p className="set-in muted">Set these in .env, then rebuild. Colours are the tokens at the top of src/app/globals.css.</p>
					</section>
				) : null}
			</div>
		</div>
	);
}
