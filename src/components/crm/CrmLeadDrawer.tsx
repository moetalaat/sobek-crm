// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Pop } from "@/components/Pop";
import { Ms } from "@/components/Ms";
import { fieldOf, fmtDate, MODULES, optionColor, subtitle, type CrmRecord, type RecordDetail } from "@/lib/crmTypes";
import { Channels } from "./Channels";
import { openCompose } from "./Compose";
import { api, Value } from "./fields";
import { TagInput } from "./TagInput";
import { toast, useKeys } from "./ux";
import { copyText } from "@/lib/copyText";

const statusField = fieldOf("leads", "status")!;
/** Shown above the tabs, or as the status and tags, so the Details tab leaves them out. */
const SHOWN = new Set(["firstName", "lastName", "title", "company", "industry", "email", "phone", "website", "bestChannel", "city", "country", "status", "tags", "googleRating", "googleReviews", "linkedin", "instagram", "facebook", "tiktok", "x", "youtube"]);
const TO_SEND = ["Draft", "Ready"];
type Tab = "pitch" | "findings" | "messages" | "details";
type Load = { state: "loading" } | { state: "error" } | { state: "ready"; d: RecordDetail };

/** Unsent messages first, oldest first, so the opening message comes before its follow-up. With none left, the latest one sent. */
function pitchMessages(all: CrmRecord[]): CrmRecord[] {
	const unsent = all.filter((m) => !m.data.status || TO_SEND.includes(String(m.data.status))).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
	return unsent.length ? unsent : [...all].sort((a, b) => b.createdAt - a.createdAt).slice(0, 1);
}

function Pitch({ d, reload }: { d: RecordDetail; reload: () => void }) {
	const r = d.record;
	const all = d.related.filter((x) => x.module === "messages");
	const list = pitchMessages(all);
	const [i, setI] = useState(0);
	useEffect(() => setI(0), [r.id]);
	const m = list[Math.min(i, list.length - 1)];
	const offerings = d.related.filter((x) => x.module === "offerings");
	const copy = async () => {
		toast((await copyText(String(m.data.body ?? ""))) ? "Message copied" : "Could not copy");
	};
	const markSent = async () => {
		const res = await api(`/api/crm/records/${m.id}`, "PATCH", { data: { status: "Sent", sentOn: new Date().toISOString().slice(0, 10) } });
		if (!res.ok) return toast("Couldn't mark it sent");
		toast("Marked as sent");
		setI(0);
		reload();
	};
	return (
		<>
			<div className="ld-hr">
				<h3 className="ld-h">Message</h3>
				{list.length > 1 ? (
					<span className="ld-step">
						<button className="ib sm" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Previous message">
							<Ms name="chevron_left" />
						</button>
						<span className="num">
							{i + 1} of {list.length}
						</span>
						<button className="ib sm" disabled={i >= list.length - 1} onClick={() => setI(i + 1)} aria-label="Next message">
							<Ms name="chevron_right" />
						</button>
					</span>
				) : null}
			</div>
			{m ? (
				<div className="ld-msg">
					<div className="ld-msg-h">
						<Link href={`/crm/messages/${m.id}`} className="ell strong">
							{m.name}
						</Link>
						<span className="muted">{[m.data.channel, m.data.status].filter(Boolean).join(", ")}</span>
					</div>
					<div className="ld-msg-b">{String(m.data.body ?? "")}</div>
					<div className="ld-msg-a">
						<button className="btn sm" onClick={copy}>
							<Ms name="content_copy" />
							Copy
						</button>
						<Link className="btn sm" href={`/crm/messages/${m.id}`}>
							<Ms name="edit" />
							Edit
						</Link>
						<div className="grow" />
						{TO_SEND.includes(String(m.data.status)) ? (
							<button className="btn sm primary" onClick={markSent}>
								Mark sent
							</button>
						) : null}
					</div>
				</div>
			) : (
				<button className="btn sm ld-new" onClick={() => openCompose({ related: r.id, ...(r.data.email ? { channel: "Email", to: r.data.email } : {}) }, { [r.id]: { name: r.name, module: r.module } }, reload)}>
					<Ms name="add" />
					New message
				</button>
			)}

			<div className="ld-hr">
				<h3 className="ld-h">Offerings</h3>
				<Link className="ib sm" href={`/crm/offerings/new?related=${r.id}${r.data.industry ? `&industry=${encodeURIComponent(String(r.data.industry))}` : ""}`} aria-label="New offering" title="New offering">
					<Ms name="add" />
				</Link>
			</div>
			{r.data.offer ? <div className="ld-offer">{String(r.data.offer)}</div> : null}
			{offerings.length || d.files.length ? (
				<div className="ld-list">
					{offerings.map((o) => (
						<div key={o.id} className="ld-it">
							{o.data.link ? (
								<a href={String(o.data.link)} target="_blank" rel="noreferrer" className="ul ell">
									{String(o.data.type ?? o.name)}
								</a>
							) : (
								<Link href={`/crm/offerings/${o.id}`} className="ul ell">
									{String(o.data.type ?? o.name)}
								</Link>
							)}
							<Link href={`/crm/offerings/${o.id}`} className="muted">
								{String(o.data.status ?? "")}
							</Link>
						</div>
					))}
					{d.files.map((f) => (
						<div key={f.id} className="ld-it">
							<a href={f.url ?? "#"} target="_blank" rel="noreferrer" className="ul ell">
								{f.name}
							</a>
							<span className="muted">{f.kind === "link" ? "Link" : "File"}</span>
						</div>
					))}
				</div>
			) : (
				<p className="muted ld-none">No offering yet</p>
			)}
		</>
	);
}

/** Quick view of a lead beside the board. There's no scrim, so another card can be clicked straight away. */
export function CrmLeadDrawer({ id, onClose, onStep, onChange }: { id: number; onClose: () => void; onStep: (dir: 1 | -1) => void; onChange: (id: number, patch: { status?: string; tags?: string }) => void }) {
	const router = useRouter();
	const [load, setLoad] = useState<Load>({ state: "loading" });
	const [tab, setTab] = useState<Tab>("pitch");
	const fetchIt = useMemo(() => () => api<RecordDetail>(`/api/crm/records/${id}`), [id]);
	useEffect(() => {
		let live = true;
		setLoad({ state: "loading" });
		void fetchIt().then((r) => live && setLoad(r.ok ? { state: "ready", d: r.data } : { state: "error" }));
		return () => {
			live = false;
		};
	}, [fetchIt]);
	const reload = () => {
		void fetchIt().then((r) => r.ok && setLoad({ state: "ready", d: r.data }));
		router.refresh();
	};
	const keys = useMemo(() => ({ Escape: onClose, j: () => onStep(1), k: () => onStep(-1) }), [onClose, onStep]);
	useKeys(keys);

	const save = async (data: Record<string, string | null>) => {
		const r = await api<RecordDetail>(`/api/crm/records/${id}`, "PATCH", { data });
		if (!r.ok) return toast(r.errors[0]?.replace(/^\w+: /, "") ?? "Couldn't save");
		setLoad({ state: "ready", d: r.data });
		onChange(id, { status: r.data.record.data.status as string, tags: (r.data.record.data.tags as string) ?? "" });
		router.refresh();
	};

	const d = load.state === "ready" ? load.d : null;
	const r = d?.record;
	const messages = d?.related.filter((x) => x.module === "messages").sort((a, b) => a.createdAt - b.createdAt) ?? [];
	const findings = d?.notes.filter((n) => n.kind === "finding") ?? [];
	const status = r?.data.status ?? "New";
	const place = r ? [r.data.industry, [r.data.city, r.data.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") : "";
	const details = MODULES.leads.sections.filter((s) => !s.offering).flatMap((s) => s.fields).filter((f) => !SHOWN.has(f.key) && r?.data[f.key] != null && r.data[f.key] !== "");

	return (
		<aside className="drawer lead-d" aria-label="Lead">
			<div className="dh">
				<div className="grow" />
				<Link className="btn sm" href={`/crm/leads/${id}`}>
					Open
				</Link>
				<a className="ib" href={`/crm/leads/${id}`} target="_blank" rel="noreferrer" aria-label="Open in new tab" title="Open in new tab">
					<Ms name="open_in_new" />
				</a>
				<button className="ib" onClick={onClose} aria-label="Close" title="Close (Esc)">
					<Ms name="close" />
				</button>
			</div>
			<div className="db">
				{load.state === "loading" ? (
					<div className="ld-sk" aria-busy="true">
						<span style={{ width: "60%", height: 24 }} />
						<span style={{ width: "40%" }} />
						<span style={{ width: 130, height: 30 }} />
						<span style={{ width: "100%", height: 80 }} />
						<span style={{ width: "100%", height: 32 }} />
						<span style={{ width: "100%", height: 180 }} />
						<span style={{ width: "100%", height: 90 }} />
					</div>
				) : null}
				{load.state === "error" ? <p className="muted">This lead couldn&apos;t be loaded.</p> : null}
				{d && r ? (
					<>
						<h2 className="ld-n">{r.name}</h2>
						{subtitle(r, d.labels) ? <div className="ld-s">{subtitle(r, d.labels)}</div> : null}
						{place ? <div className="ld-s">{place}</div> : null}
						<div className="ld-row">
							<Pop
								trigger={(open) => (
									<button className="chip" onClick={open}>
										<span className="dot7" style={{ background: optionColor(statusField, status) ?? "var(--s8)" }} />
										{String(status)}
										<Ms name="expand_more" />
									</button>
								)}
							>
								{(close) =>
									statusField.options!.map((o) => (
										<button key={o.v} onClick={() => (close(), void save({ status: o.v }))}>
											<span className="dot7" style={{ background: o.c }} />
											{o.v}
										</button>
									))
								}
							</Pop>
							{r.data.googleRating != null ? (
								<a className="ld-rate" href={r.data.google ? String(r.data.google) : undefined} target="_blank" rel="noreferrer" title="Google Maps">
									<Ms name="star" fill />
									{Number(r.data.googleRating).toFixed(1)}
									{r.data.googleReviews != null ? ` (${r.data.googleReviews})` : ""}
								</a>
							) : null}
						</div>

						<div className="ld-basic">
							{(["email", "phone", "website", "bestChannel"] as const).filter((k) => r.data[k] != null && r.data[k] !== "").map((k) => (
								<div key={k} className="ld-b">
									<span className="muted">{fieldOf("leads", k)?.label}</span>
									<Value f={fieldOf("leads", k)} v={r.data[k]} labels={d.labels} />
								</div>
							))}
						</div>
						<Channels data={r.data} links />

						<div className="rv-tabs ld-tabs">
							{(
								[
									["pitch", "Pitch", 0],
									["findings", "Findings", findings.length],
									["messages", "Messages", messages.length],
									["details", "Details", 0],
								] as const
							).map(([k, label, n]) => (
								<button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
									{label}
									{n ? <span className="num">{n}</span> : null}
								</button>
							))}
						</div>

						{tab === "pitch" ? <Pitch d={d} reload={reload} /> : null}

						{tab === "findings" ? (
							findings.length ? (
								<div className="ld-list ld-pad">
									{findings.map((n) => (
										<div key={n.id} className="ld-f">
											{n.body}
											{n.source ? (
												<a href={n.source} target="_blank" rel="noreferrer" className="ul muted">
													Source
												</a>
											) : null}
										</div>
									))}
								</div>
							) : (
								<p className="muted ld-none">No findings yet</p>
							)
						) : null}

						{tab === "messages" ? (
							messages.length ? (
								<div className="ld-list ld-pad">
									{messages.map((m) => (
										<div key={m.id} className="ld-it">
											<Link href={`/crm/messages/${m.id}`} className="ul ell">
												{m.name}
											</Link>
											<span className="muted">{[m.data.status, m.data.sentOn ? fmtDate(m.data.sentOn) : null].filter(Boolean).join(", ")}</span>
										</div>
									))}
								</div>
							) : (
								<p className="muted ld-none">No messages yet</p>
							)
						) : null}

						{tab === "details" ? (
							<>
								<h3 className="ld-h">Tags</h3>
								<TagInput key={String(r.id)} value={r.data.tags} onChange={(v) => void save({ tags: v })} />
								{details.length ? (
									<div className="ld-props">
										{details.map((f) => (
											<div key={f.key} className="ld-p">
												<span className="muted">{f.label}</span>
												<Value f={f} v={r.data[f.key]} labels={d.labels} long={f.type === "textarea"} />
											</div>
										))}
									</div>
								) : null}
							</>
						) : null}
					</>
				) : null}
			</div>
		</aside>
	);
}
