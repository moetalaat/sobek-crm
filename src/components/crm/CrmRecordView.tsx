// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { BRAND } from "@/brand";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pop } from "@/components/Pop";
import {
	ACTIVITY_MODULES,
	fieldOf,
	fieldsOf,
	fmtDate,
	initials,
	isClosed,
	MODULES,
	OFFER_MODULES,
	optionColor,
	subtitle,
	type CrmFile,
	type CrmRecord,
	type Field,
	type Labels,
	type ModuleKey,
	type Note,
	type RecordDetail,
	type Values,
} from "@/lib/crmTypes";
import { CrmIntel } from "./CrmIntel";
import { openCompose } from "./Compose";
import { api, FieldInput, Value } from "./fields";
import { Confirm, toast, useBack, useKeys } from "./ux";
import { copyText } from "@/lib/copyText";
import { Icon } from "@/components/Icon";

const person = (m: ModuleKey) => m === "leads" || m === "contacts" || m === "accounts";

const copy = copyText;

const ago = (ms: number) => {
	const m = Math.round((Date.now() - ms) / 6e4);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	if (m < 1440) return `${Math.round(m / 60)}h ago`;
	return fmtDate(ms);
};
const fileSize = (n: number | null) => (n == null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
function fileIcon(f: CrmFile): string {
	if (f.kind === "link") return "language";
	const n = f.name.toLowerCase();
	if (f.mime === "application/pdf" || n.endsWith(".pdf")) return "picture_as_pdf";
	if (f.mime?.startsWith("image/")) return "image";
	if (/\.(docx?|pages|rtf)$/.test(n)) return "description";
	if (/\.(xlsx?|numbers)$/.test(n)) return "table_view";
	if (n.endsWith(".csv")) return "csv";
	if (/\.(pptx?|key)$/.test(n)) return "slideshow";
	if (/\.(zip|rar|7z)$/.test(n)) return "folder_zip";
	if (f.mime?.startsWith("video/")) return "video_file";
	return "draft";
}

// ---------- form (create / edit all fields) ----------

function RecordForm({ module, initial, labels: initLabels, editingId, onCancel }: { module: ModuleKey; initial: Values; labels: Labels; editingId: number | null; onCancel: () => void }) {
	const def = MODULES[module];
	const router = useRouter();
	const [v, setV] = useState<Values>(initial);
	const [labels, setLabels] = useState<Labels>(initLabels);
	const [errors, setErrors] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);
	const [discard, setDiscard] = useState(false);
	const bad = new Set(errors.map((e) => e.split(":")[0]));
	const dirty = JSON.stringify(v) !== JSON.stringify(initial);
	const cancel = () => (dirty ? setDiscard(true) : onCancel());
	const keys = useMemo(() => ({ Escape: () => (dirty ? setDiscard(true) : onCancel()) }), [dirty, onCancel]);
	useKeys(keys);

	const save = async (andNew = false) => {
		setBusy(true);
		const data = Object.fromEntries(fieldsOf(module).map((f) => [f.key, v[f.key] ?? null]));
		const r = editingId
			? await api<RecordDetail>(`/api/crm/records/${editingId}`, "PATCH", { data })
			: await api<{ record: CrmRecord; duplicates: { id: number; name: string; module: ModuleKey }[] }>("/api/crm/records", "POST", { module, data });
		setBusy(false);
		if (!r.ok) return setErrors(r.errors);
		router.refresh();
		toast(editingId ? "Saved" : `${def.single} created`);
		if (editingId) return onCancel();
		const created = r.data as { record: CrmRecord; duplicates: { id: number; name: string; module: ModuleKey }[] };
		if (created.duplicates.length)
			try {
				sessionStorage.setItem(`crm.dupes.${created.record.id}`, JSON.stringify(created.duplicates));
			} catch {}
		if (andNew) {
			setV({});
			setErrors([]);
			router.replace(`/crm/${module}/new`);
		} else router.replace(`/crm/${module}/${created.record.id}`);
	};

	return (
		<div className="rv">
			<div className="rv-bar">
				<button className="ib back" onClick={cancel} aria-label="Back" title="Back (Esc)">
					<Icon name="arrow_back" />
				</button>
				<button className="crumb-l" onClick={cancel}>
					<Icon name={def.icon} />
					{def.name}
				</button>
				<Icon name="chevron_right" className="crumb-sep" />
				<span className="crumb-c">{editingId ? `Edit ${def.single.toLowerCase()}` : `New ${def.single.toLowerCase()}`}</span>
				<div className="grow" />
				<button className="btn" onClick={cancel}>
					Cancel
				</button>
				{!editingId ? (
					<button className="btn" disabled={busy} onClick={() => save(true)}>
						Save and new
					</button>
				) : null}
				<button className="btn primary" disabled={busy} onClick={() => save()} title="Save (Ctrl+Enter)">
					Save
				</button>
			</div>
			{discard ? <Confirm title="Discard your changes?" action="Discard" onConfirm={onCancel} onClose={() => setDiscard(false)} /> : null}
			<div className="rf">
				{errors.length ? <div className="ferr">{errors.join(". ")}</div> : null}
				{def.sections.map((s) => (
					<section key={s.title} className="rf-sec">
						<h3>{s.title}</h3>
						<div className="rf-grid">
							{s.fields.map((f) => (
								<label key={f.key} className={`rf-f ${f.wide || f.type === "textarea" ? "wide" : ""}`}>
									<span className="rf-l">
										{f.label}
										{f.required ? <b className="req">*</b> : null}
									</span>
									<FieldInput
										f={f}
										value={v[f.key]}
										labels={labels}
										invalid={bad.has(f.key)}
										onChange={(x, l) => {
											setV((o) => ({ ...o, [f.key]: x }));
											if (l && typeof x === "number") setLabels((o) => ({ ...o, [x]: l }));
										}}
										onKey={(e) => {
											if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
										}}
									/>
								</label>
							))}
						</div>
					</section>
				))}
			</div>
		</div>
	);
}

// ---------- details panel row: click to edit, Enter or click away saves, Escape cancels ----------

type Save = (k: string, v: string | number | null, l?: { name: string; module: ModuleKey }) => Promise<string[]>;

function PropRow({ f, record, labels, onSave, row }: { f: Field; record: CrmRecord; labels: Labels; onSave: Save; row?: boolean }) {
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState<string | number | null>(null);
	const [lab, setLab] = useState<{ name: string; module: ModuleKey } | undefined>();
	const [err, setErr] = useState<string | null>(null);
	const ref = useRef<HTMLDivElement>(null);
	const v = record.data[f.key] ?? null;
	const long = f.type === "textarea";
	const start = () => {
		setDraft(v);
		setErr(null);
		setEditing(true);
	};
	const commit = async (val = draft, l = lab) => {
		if (val === v || ((val === "" || val === null) && v === null)) return setEditing(false);
		const e = await onSave(f.key, val, l);
		if (e.length) setErr(e.join(". ").replace(/^\w+: /, ""));
		else setEditing(false);
	};
	useEffect(() => {
		if (!editing || f.type === "lookup") return;
		const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && void commit();
		document.addEventListener("mousedown", onDown);
		return () => document.removeEventListener("mousedown", onDown);
	});
	return (
		<div className={`prop ${row ? "row" : ""} ${long ? "long" : ""} ${editing ? "editing" : ""}`} ref={ref}>
			<span className="prop-l">{f.label}</span>
			{editing ? (
				<div className="prop-e">
					<FieldInput
						f={f}
						value={draft}
						labels={lab && typeof draft === "number" ? { ...labels, [draft]: lab } : labels}
						autoFocus
						invalid={!!err}
						onChange={(x, l) => {
							setDraft(x);
							setLab(l);
							if (f.type === "select" || f.type === "lookup") void commit(x, l);
						}}
						onKey={(e) => {
							if (e.key === "Escape") setEditing(false);
							if (e.key === "Enter" && (!long || e.metaKey || e.ctrlKey)) {
								e.preventDefault();
								void commit();
							}
						}}
					/>
					{err ? <div className="ferr">{err}</div> : null}
				</div>
			) : (
				<div className="prop-v" onClick={(e) => !(e.target as HTMLElement).closest("a") && start()}>
					<Value f={f} v={v} labels={labels} long={long} />
				</div>
			)}
		</div>
	);
}

/** The status/stage/rating chip under the name: a hairline button that opens the options. */
function Picker({ f, value, onPick }: { f: Field; value: unknown; onPick: (v: string | null) => void }) {
	return (
		<Pop
			trigger={(open) => (
				<button className="chip" onClick={open}>
					{value ? <span className="dot7" style={{ background: optionColor(f, value) ?? "var(--s8)" }} /> : null}
					{value ? String(value) : f.label}
					<Icon name="expand_more" />
				</button>
			)}
		>
			{(close) => (
				<>
					{f.options!.map((o) => (
						<button key={o.v} onClick={() => (close(), onPick(o.v))}>
							<span className="dot7" style={{ background: o.c }} />
							{o.v}
							{value === o.v ? <Icon name="check" className="ck" /> : null}
						</button>
					))}
					{value ? (
						<>
							<div className="sep" />
							<button onClick={() => (close(), onPick(null))}>Clear</button>
						</>
					) : null}
				</>
			)}
		</Pop>
	);
}

// ---------- offering ----------

function Attachments({ files, onDelete }: { files: CrmFile[]; onDelete?: (id: number) => void }) {
	if (!files.length) return null;
	return (
		<div className="att">
			{files.map((f) => (
				<div key={f.id} className="att-r">
					<Icon name={fileIcon(f)} />
					<a className="att-n" href={f.url ?? "#"} target="_blank" rel="noreferrer">
						{f.name}
					</a>
					<span className="att-m">{f.kind === "link" ? (f.url ?? "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0] : fileSize(f.size)}</span>
					<span className="grow" />
					{f.kind === "file" ? (
						<a className="ib sm" href={`${f.url}?download`} aria-label="Download">
							<Icon name="download" />
						</a>
					) : (
						<button className="ib sm" aria-label="Copy link" onClick={() => copy(f.url ?? "")}>
							<Icon name="content_copy" />
						</button>
					)}
					{onDelete ? (
						<Pop
							align="right"
							trigger={(o) => (
								<button className="ib sm" onClick={o} aria-label="Remove">
									<Icon name="close" />
								</button>
							)}
						>
							{(c) => (
								<button style={{ color: "var(--bad)" }} onClick={() => (c(), onDelete(f.id))}>
									Remove {f.kind}
								</button>
							)}
						</Pop>
					) : null}
				</div>
			))}
		</div>
	);
}

function OfferingCard({ d, setD, onSave, filesOnly }: { d: RecordDetail; setD: (d: RecordDetail) => void; onSave: Save; filesOnly?: boolean }) {
	const r = d.record;
	const [edit, setEdit] = useState<"offer" | "details" | null>(null);
	const [draft, setDraft] = useState("");
	const [link, setLink] = useState<{ url: string; name: string } | null>(null);
	const [over, setOver] = useState(false);
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState<string | null>(null);
	const input = useRef<HTMLInputElement>(null);
	const offer = (r.data.offer as string) ?? "";
	const details = (r.data.offerDetails as string) ?? "";

	const upload = async (list: FileList | File[]) => {
		const fs = [...list];
		if (!fs.length) return;
		setBusy(true);
		setErr(null);
		const form = new FormData();
		for (const f of fs) form.append("file", f);
		const res = await fetch(`/api/crm/records/${r.id}/files`, { method: "POST", body: form });
		const j = await res.json().catch(() => null);
		setBusy(false);
		if (!res.ok) return setErr(j?.errors?.join(". ") ?? "Upload failed");
		setD(j);
	};
	const addLink = async () => {
		if (!link?.url.trim()) return setLink(null);
		const res = await api<RecordDetail>(`/api/crm/records/${r.id}/files`, "POST", link);
		if (res.ok) {
			setD(res.data);
			setLink(null);
		} else setErr(res.errors.join(". "));
	};
	const del = async (id: number) => {
		await api(`/api/crm/files/${id}`, "DELETE");
		const res = await api<RecordDetail>(`/api/crm/records/${r.id}`);
		if (res.ok) setD(res.data);
	};
	const saveText = async () => {
		const k = edit === "offer" ? "offer" : "offerDetails";
		const e = await onSave(k, draft.trim() ? draft : null);
		if (!e.length) setEdit(null);
	};

	return (
		<section
			className={`card2 offer ${over ? "over" : ""}`}
			onDragOver={(e) => {
				if (e.dataTransfer.types.includes("Files")) {
					e.preventDefault();
					setOver(true);
				}
			}}
			onDragLeave={() => setOver(false)}
			onDrop={(e) => {
				e.preventDefault();
				setOver(false);
				void upload(e.dataTransfer.files);
			}}
		>
			<div className="card2-h">
				<h3>{filesOnly ? "Files" : "Offering"}</h3>
				<div className="grow" />
				<button className="btn sm" onClick={() => setLink({ url: "", name: "" })}>
					<Icon name="link" />
					Link
				</button>
				<button className="btn sm" disabled={busy} onClick={() => input.current?.click()}>
					<Icon name={busy ? "progress_activity" : "attach_file"} className={busy ? "spin" : ""} />
					Attach
				</button>
				<input ref={input} type="file" multiple hidden onChange={(e) => (e.target.files ? void upload(e.target.files) : null, (e.target.value = ""))} />
			</div>
			{filesOnly ? null : <div className="offer-b">
				{edit === "offer" ? (
					<input
						className="fin offer-in"
						autoFocus
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						onBlur={saveText}
						onKeyDown={(e) => {
							if (e.key === "Enter") void saveText();
							if (e.key === "Escape") setEdit(null);
						}}
					/>
				) : (
					<button className={`offer-t ${offer ? "" : "empty"}`} onClick={() => (setDraft(offer), setEdit("offer"))}>
						{offer || "What are you offering?"}
					</button>
				)}
				{edit === "details" ? (
					<textarea
						className="fin"
						autoFocus
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						onBlur={saveText}
						onKeyDown={(e) => {
							if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void saveText();
							if (e.key === "Escape") setEdit(null);
						}}
					/>
				) : (
					<button className={`offer-d ${details ? "" : "empty"}`} onClick={() => (setDraft(details), setEdit("details"))}>
						{details || "Details"}
					</button>
				)}
			</div>}
			{link ? (
				<div className="offer-link">
					<input className="fin" autoFocus placeholder="https://" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={(e) => (e.key === "Enter" ? void addLink() : e.key === "Escape" ? setLink(null) : null)} />
					<input className="fin" placeholder="Name" value={link.name} onChange={(e) => setLink({ ...link, name: e.target.value })} onKeyDown={(e) => (e.key === "Enter" ? void addLink() : e.key === "Escape" ? setLink(null) : null)} />
					<button className="btn sm" onClick={() => setLink(null)}>
						Cancel
					</button>
					<button className="btn sm primary" onClick={addLink}>
						Add
					</button>
				</div>
			) : null}
			{err ? <div className="ferr pad">{err}</div> : null}
			<Attachments files={d.files} onDelete={del} />
			{over ? <div className="drop">Drop to attach</div> : null}
		</section>
	);
}

// ---------- research & notes ----------

function NotesBox({ kind, notes, onAdd, onDelete, onEdit }: { kind: "note" | "finding"; notes: Note[]; onAdd: (body: string, source: string) => Promise<void>; onDelete: (id: number) => void; onEdit: (id: number, body: string, source: string | null) => Promise<void> }) {
	const [body, setBody] = useState("");
	const [source, setSource] = useState("");
	const [edit, setEdit] = useState<{ id: number; body: string; source: string } | null>(null);
	const finding = kind === "finding";
	return (
		<>
			{notes.map((n) =>
				edit?.id === n.id ? (
					<div key={n.id} className="ncomp edit">
						<textarea className="fin" value={edit.body} autoFocus onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
						<div className="nrow">
							{finding ? <input className="fin" placeholder="Source link" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /> : <span className="grow" />}
							<button className="btn sm" onClick={() => setEdit(null)}>
								Cancel
							</button>
							<button className="btn sm primary" onClick={async () => (await onEdit(n.id, edit.body, edit.source || null), setEdit(null))}>
								Save
							</button>
						</div>
					</div>
				) : (
					<div key={n.id} className="nitem">
						<Icon name={finding ? "lightbulb" : "sticky_note_2"} />
						<div className="nb">
							<div className="nt">{n.body}</div>
							<div className="nm2">
								<span>{ago(n.createdAt)}</span>
								{n.source ? (
									<a href={n.source} target="_blank" rel="noreferrer">
										{n.source.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}
										<Icon name="arrow_outward" />
									</a>
								) : null}
							</div>
						</div>
						<div className="nacts">
							<button className="ib sm" aria-label="Edit" onClick={() => setEdit({ id: n.id, body: n.body, source: n.source ?? "" })}>
								<Icon name="edit" />
							</button>
							<Pop
								align="right"
								trigger={(o) => (
									<button className="ib sm" aria-label="Delete" onClick={o}>
										<Icon name="close" />
									</button>
								)}
							>
								{(c) => (
									<button style={{ color: "var(--bad)" }} onClick={() => (c(), onDelete(n.id))}>
										Delete {finding ? "finding" : "note"}
									</button>
								)}
							</Pop>
						</div>
					</div>
				),
			)}
			<div className="ncomp">
				<textarea
					className="fin compose"
					placeholder={finding ? "Add a finding" : "Add a note"}
					value={body}
					onChange={(e) => setBody(e.target.value)}
					onKeyDown={async (e) => {
						if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && body.trim()) {
							await onAdd(body, source);
							setBody("");
							setSource("");
						}
						if (e.key === "Escape") {
							e.currentTarget.blur();
							setBody("");
						}
					}}
				/>
				{body.trim() ? (
					<div className="nrow">
						{finding ? <input className="fin" placeholder="Source link" value={source} onChange={(e) => setSource(e.target.value)} /> : <span className="grow" />}
						<button className="btn sm" onClick={() => (setBody(""), setSource(""))}>
							Cancel
						</button>
						<button className="btn sm primary" onClick={async () => (await onAdd(body, source), setBody(""), setSource(""))}>
							Save
						</button>
					</div>
				) : null}
			</div>
		</>
	);
}

/** Related records as compact rows: icon, name, a couple of values, date. */
const REL_META: Partial<Record<ModuleKey, string[]>> = {
	contacts: ["title", "email"],
	deals: ["stage", "amount"],
	messages: ["channel", "status"],
	offerings: ["type", "status"],
	tasks: ["status", "due"],
	meetings: ["from"],
	calls: ["status", "start"],
};
function RelRows({ rows, labels, empty }: { rows: CrmRecord[]; labels: Labels; empty: string }) {
	if (!rows.length) return <div className="rnone">{empty}</div>;
	return (
		<div className="rel-l">
			{rows.map((r) => (
				<Link key={r.id} href={`/crm/${r.module}/${r.id}`} className={`rel-r ${isClosed(r) ? "closed" : ""}`}>
					<Icon name={MODULES[r.module].icon} />
					<span className="rel-n">{r.name}</span>
					{(REL_META[r.module] ?? []).filter((k) => r.data[k] != null && r.data[k] !== "").map((k) => (
						<span key={k} className="rel-m">
							<Value f={fieldOf(r.module, k)} v={r.data[k]} labels={labels} />
						</span>
					))}
					<span className="grow" />
					<span className="rel-d">{fmtDate(r.createdAt)}</span>
				</Link>
			))}
		</div>
	);
}

// ---------- convert ----------

function ConvertModal({ d, onClose }: { d: RecordDetail; onClose: () => void }) {
	const router = useRouter();
	const lead = d.record.data;
	const [withDeal, setWithDeal] = useState(false);
	const [deal, setDeal] = useState({ name: `${lead.company || d.record.name} deal`, amount: "", stage: "Qualification", closingDate: "" });
	const [err, setErr] = useState<string[]>([]);
	const stages = fieldOf("deals", "stage")!.options!;
	return (
		<>
			<div className="scrim" onClick={onClose} />
			<div className="modal">
				<h3>Convert {d.record.name}</h3>
				<div className="f conv">
					{lead.company ? (
						<div>
							<Icon name="apartment" />
							Account <b>{String(lead.company)}</b>
						</div>
					) : null}
					<div>
						<Icon name="contacts" />
						Contact <b>{d.record.name}</b>
					</div>
				</div>
				<label className="f chk">
					<input type="checkbox" checked={withDeal} onChange={(e) => setWithDeal(e.target.checked)} />
					Also create a deal
				</label>
				{withDeal ? (
					<>
						<div className="f">
							<label>Deal name</label>
							<input value={deal.name} onChange={(e) => setDeal({ ...deal, name: e.target.value })} />
						</div>
						<div className="f two">
							<div>
								<label>Amount</label>
								<input type="number" value={deal.amount} onChange={(e) => setDeal({ ...deal, amount: e.target.value })} />
							</div>
							<div>
								<label>Closing date</label>
								<input type="date" value={deal.closingDate} onChange={(e) => setDeal({ ...deal, closingDate: e.target.value })} />
							</div>
						</div>
						<div className="f">
							<label>Stage</label>
							<select value={deal.stage} onChange={(e) => setDeal({ ...deal, stage: e.target.value })}>
								{stages.map((s) => (
									<option key={s.v}>{s.v}</option>
								))}
							</select>
						</div>
					</>
				) : null}
				{err.length ? <div className="f e">{err.join(". ")}</div> : null}
				<div className="mf">
					<button className="btn" onClick={onClose}>
						Cancel
					</button>
					<button
						className="btn primary"
						onClick={async () => {
							const r = await api<{ contactId: number }>(`/api/crm/records/${d.record.id}/convert`, "POST", {
								deal: withDeal ? { name: deal.name, amount: deal.amount === "" ? null : Number(deal.amount), stage: deal.stage, closingDate: deal.closingDate || null } : null,
							});
							if (!r.ok) return setErr(r.errors);
							toast("Lead converted");
							router.replace(`/crm/contacts/${r.data.contactId}`);
							router.refresh();
						}}
					>
						Convert
					</button>
				</div>
			</div>
		</>
	);
}

// ---------- timeline ----------

function Timeline({ d }: { d: RecordDetail }) {
	const items = [
		...d.timeline.map((t) => ({
			at: t.createdAt,
			icon: /^Finding/.test(t.text) ? "lightbulb" : /^Note/.test(t.text) ? "sticky_note_2" : /^Offering/.test(t.text) ? "attach_file" : "history",
			text: t.text,
			body: t.detail,
			who: t.actor,
		})),
		...d.related.map((r) => ({ at: r.createdAt, icon: MODULES[r.module].icon, text: `${MODULES[r.module].single} added: ${r.name}`, body: null as string | null, who: null as string | null })),
	].sort((a, b) => b.at - a.at);
	const days: { day: string; items: typeof items }[] = [];
	for (const it of items) {
		const k = new Date(it.at).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
		if (days[days.length - 1]?.day !== k) days.push({ day: k, items: [] });
		days[days.length - 1].items.push(it);
	}
	return (
		<div className="tl">
			{days.map((g) => (
				<div key={g.day}>
					<div className="tl-day">{g.day}</div>
					{g.items.map((it, i) => (
						<div key={i} className="tl-it">
							<Icon name={it.icon} />
							<div className="tl-x">
								<div>{it.text}</div>
								{it.body ? <div className="tl-body">{it.body}</div> : null}
							</div>
							<span className="tl-time">
								{it.who ? <span className="tl-who">{it.who === BRAND.owner ? "You" : it.who} · </span> : null}
								{new Date(it.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
							</span>
						</div>
					))}
				</div>
			))}
		</div>
	);
}

// ---------- record page ----------

type Tab = "overview" | "intel" | "offering" | "activities" | "messages" | "notes" | "timeline";

export function CrmRecordView({ module, detail, prefill, prefillLabels }: { module: ModuleKey; detail: RecordDetail | null; prefill?: Values; prefillLabels?: Labels }) {
	const def = MODULES[module];
	const router = useRouter();
	const [d, setD] = useState<RecordDetail | null>(detail);
	useEffect(() => setD(detail), [detail]);
	const [editing, setEditing] = useState(false);
	const [tab, setTab] = useState<Tab>("overview");
	const [converting, setConverting] = useState(false);
	const [copied, setCopied] = useState(false);
	const [dupes, setDupes] = useState<{ id: number; name: string; module: ModuleKey }[]>([]);
	const [showEmpty, setShowEmpty] = useState(false);
	const [msgEdit, setMsgEdit] = useState<{ subject: string; body: string } | null>(null);
	const [confirmDel, setConfirmDel] = useState(false);
	const back = useBack(`/crm/${module}`);
	const keys = useMemo(
		(): Record<string, () => void> =>
			d && !editing
				? {
						Escape: back,
						k: () => void (d.prev && router.push(`/crm/${module}/${d.prev}`)),
						j: () => void (d.next && router.push(`/crm/${module}/${d.next}`)),
						e: () => setEditing(true),
					}
				: {},
		[d, editing, back, router, module],
	);
	useKeys(keys);

	useEffect(() => {
		if (!detail) return;
		try {
			const k = `crm.dupes.${detail.record.id}`;
			const s = sessionStorage.getItem(k);
			if (s) {
				setDupes(JSON.parse(s));
				sessionStorage.removeItem(k);
			}
		} catch {}
	}, [detail]);

	if (!d || editing)
		return (
			<RecordForm
				module={module}
				initial={d ? d.record.data : (prefill ?? {})}
				labels={d ? d.labels : (prefillLabels ?? {})}
				editingId={d?.record.id ?? null}
				onCancel={() => (d ? setEditing(false) : back())}
			/>
		);

	const r = d.record;
	const saveMany = async (data: Values, l?: Labels) => {
		const res = await api<RecordDetail>(`/api/crm/records/${r.id}`, "PATCH", { data });
		if (!res.ok) return res.errors;
		setD(l ? { ...res.data, labels: { ...res.data.labels, ...l } } : res.data);
		router.refresh();
		return [];
	};
	const save: Save = (k, v, l) => saveMany({ [k]: v }, l && typeof v === "number" ? { [v]: l } : undefined);
	const reload = async () => {
		const res = await api<RecordDetail>(`/api/crm/records/${r.id}`);
		if (res.ok) setD(res.data);
	};
	const addNote = async (kind: "note" | "finding", body: string, source: string) => {
		const res = await api<RecordDetail>(`/api/crm/records/${r.id}/notes`, "POST", { kind, body, source });
		if (res.ok) setD(res.data);
	};
	const delNote = async (id: number) => (await api(`/api/crm/notes/${id}`, "DELETE"), reload());
	const editNote = async (id: number, body: string, source: string | null) => (await api(`/api/crm/notes/${id}`, "PATCH", { body, source }), reload());
	const del = async () => {
		await api(`/api/crm/records/${r.id}`, "DELETE");
		toast(`${def.single} deleted`);
		router.replace(`/crm/${module}`);
		router.refresh();
	};

	const offerable = OFFER_MODULES.includes(module);
	const isOfferingRecord = module === "offerings";
	const madeOfferings = d.related.filter((x) => x.module === "offerings");
	const isMsg = module === "messages";
	const findings = d.notes.filter((n) => n.kind === "finding");
	const notes = d.notes.filter((n) => n.kind === "note");
	const acts = d.related.filter((x) => ACTIVITY_MODULES.includes(x.module));
	const openActs = acts.filter((x) => !isClosed(x));
	const msgs = d.related.filter((x) => x.module === "messages");
	const contacts = d.related.filter((x) => x.module === "contacts");
	const deals = d.related.filter((x) => x.module === "deals");
	const relFor = (m: ModuleKey) => {
		if (m === "contacts") return `account=${r.id}`;
		if (m === "deals") return module === "contacts" ? `contact=${r.id}${r.data.account ? `&account=${r.data.account}` : ""}` : `account=${r.id}`;
		return `related=${r.id}`;
	};
	const newMsg = () =>
		openCompose(
			{ related: r.id, ...(r.data.email ? { channel: "Email", to: r.data.email } : {}), ...(r.data.offer ? { subject: r.data.offer } : {}) },
			{ [r.id]: { name: r.name, module: r.module } },
		);
	const pickers = (module === "leads" ? ["status", "rating"] : def.kanban ? [def.kanban] : []).map((k) => fieldOf(module, k)!).filter(Boolean);
	const pickerKeys = new Set(pickers.map((p) => p.key));
	// Every section except the offering (and a message's body, which is the main column). The first one fills the
	// identity card; the rest are details panels on the overview. The name fields are the title, tags get a panel.
	const sideSections = def.sections.filter((s) => !s.offering && !(isMsg && s.title === "Body"));
	const isEmpty = (f: Field) => r.data[f.key] == null || r.data[f.key] === "";
	const shown = (f: Field) => !pickerKeys.has(f.key) && !(def.nameKeys ?? []).includes(f.key) && f.type !== "tags";
	const cardFields = (sideSections[0]?.fields ?? []).filter(shown);
	const detailSections = sideSections.slice(1).map((s) => ({ title: s.title, fields: s.fields.filter(shown) }));
	const tagField = def.sections.flatMap((s) => s.fields).find((f) => f.type === "tags");
	const emptyCount = [...cardFields, ...detailSections.flatMap((s) => s.fields)].filter(isEmpty).length;
	const sub = subtitle(r, d.labels);
	const company = module === "leads" && r.data.company ? String(r.data.company) : null;
	const cardSub = company ? [r.data.title, r.data.city, r.data.industry].filter(Boolean).map(String).join(" · ") : sub;
	const lede = [`Updated ${ago(r.updatedAt)}`, r.data.source ? `Found on ${String(r.data.source)}` : null].filter(Boolean).join(" · ");
	// Progress through the pipeline field (status, stage), leaving out the dead ends.
	const flow = def.kanban ? fieldOf(module, def.kanban) : undefined;
	const steps = (flow?.options ?? []).filter((o) => !/lost|not a fit|cancel/i.test(o.v));
	const at = flow ? steps.findIndex((o) => o.v === r.data[flow.key]) : -1;
	const draft = msgs.filter((x) => x.data.status === "Draft").sort((a, b) => b.updatedAt - a.updatedAt)[0];
	const recent = [...d.timeline].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4);
	// Details on the left, tags and activity on the right; one column when either side would be empty.
	const hasDetails = detailSections.some((s) => s.fields.some((f) => showEmpty || !isEmpty(f)));
	const split = hasDetails && (!!tagField || recent.length > 0);

	const tabs: { k: Tab; label: string; n?: number }[] = [
		{ k: "overview", label: "Overview" },
		...(person(module) ? [{ k: "intel" as Tab, label: "Intel" }] : []),
		...(offerable ? [{ k: "offering" as Tab, label: "Offering", n: d.files.length + madeOfferings.length }] : []),
		...(isOfferingRecord ? [{ k: "offering" as Tab, label: "Files", n: d.files.length }] : []),
		...(isMsg || isOfferingRecord || ACTIVITY_MODULES.includes(module) ? [] : [{ k: "activities" as Tab, label: "Activities", n: acts.length }, { k: "messages" as Tab, label: "Messages", n: msgs.length }]),
		...(ACTIVITY_MODULES.includes(module) ? [] : [{ k: "notes" as Tab, label: "Notes", n: notes.length }]),
		{ k: "timeline", label: "Timeline" },
	];

	const NewActivity = () => (
		<Pop
			align="right"
			trigger={(o) => (
				<button className="btn sm" onClick={o}>
					<Icon name="add" />
					Add
				</button>
			)}
		>
			{() =>
				ACTIVITY_MODULES.map((m) => (
					<button key={m} onClick={() => router.push(`/crm/${m}/new?related=${r.id}`)}>
						<Icon name={MODULES[m].icon} style={{ color: "var(--muted)" }} />
						{MODULES[m].single}
					</button>
				))
			}
		</Pop>
	);

	const sendBits = (
		<>
			<button className="btn sm" onClick={async () => (await copy(String(r.data.body ?? "")), setCopied(true), toast("Message copied"), setTimeout(() => setCopied(false), 1500))}>
				<Icon name={copied ? "check" : "content_copy"} />
				{copied ? "Copied" : "Copy"}
			</button>
			{r.data.channel === "Email" && r.data.to ? (
				<a className="btn sm" href={`mailto:${r.data.to}?subject=${encodeURIComponent(String(r.data.subject ?? ""))}&body=${encodeURIComponent(String(r.data.body ?? ""))}`}>
					<Icon name="mail" />
					Open in mail
				</a>
			) : null}
			{r.data.status === "Draft" || r.data.status === "Ready" || !r.data.status ? (
				<button className="btn sm primary" onClick={async () => ((await saveMany({ status: "Sent", sentOn: new Date().toISOString().slice(0, 10) })).length ? null : toast("Marked as sent"))}>
					<Icon name="send" />
					Mark sent
				</button>
			) : null}
		</>
	);

	return (
		<div className="rp">
			<div className="ph">
				<button className="ph-back" onClick={back} aria-label="Back" title="Back (Esc)">
					<Icon name="arrow_back" />
				</button>
				<div className="ph-t">
					<h1>{company ?? r.name}</h1>
					<p>{lede}</p>
				</div>
				<div className="ph-acts">
					{person(module) || module === "deals" ? (
						<button className="btn primary" onClick={newMsg}>
							<Icon name="send" />
							Message
						</button>
					) : null}
					{offerable ? (
						<Link className="btn" href={`/crm/offerings/new?related=${r.id}${r.data.industry ? `&industry=${encodeURIComponent(String(r.data.industry))}` : ""}`}>
							<Icon name="add" />
							Add offering
						</Link>
					) : null}
					{module === "leads" ? (
						<button className="btn" onClick={() => setConverting(true)}>
							<Icon name="swap_horiz" />
							Convert
						</button>
					) : null}
					{module === "tasks" && !isClosed(r) ? (
						<button className="btn primary" onClick={async () => ((await save("status", "Completed")).length ? null : toast("Task completed"))}>
							<Icon name="check" />
							Complete
						</button>
					) : null}
				</div>
				<div className="ph-more">
					<Pop
						align="right"
						trigger={(o) => (
							<button className="ib" onClick={o} aria-label="More" title="More">
								<Icon name="more_horiz" />
							</button>
						)}
					>
						{(c) => (
							<>
								<button onClick={() => (c(), setEditing(true))} title="E">
									<Icon name="edit" style={{ color: "var(--muted)" }} />
									Edit all fields
								</button>
								<button
									onClick={() => {
										c();
										const q = new URLSearchParams(Object.entries(r.data).map(([k, v]) => [k, String(v)]));
										router.push(`/crm/${module}/new?${q}`);
									}}
								>
									<Icon name="content_copy" style={{ color: "var(--muted)" }} />
									Duplicate
								</button>
								<button disabled={!d.prev} onClick={() => (c(), d.prev && router.push(`/crm/${module}/${d.prev}`))} title="K">
									<Icon name="expand_less" style={{ color: "var(--muted)" }} />
									Previous {def.single.toLowerCase()}
								</button>
								<button disabled={!d.next} onClick={() => (c(), d.next && router.push(`/crm/${module}/${d.next}`))} title="J">
									<Icon name="expand_more" style={{ color: "var(--muted)" }} />
									Next {def.single.toLowerCase()}
								</button>
								<div className="sep" />
								<button style={{ color: "var(--bad)" }} onClick={() => (c(), setConfirmDel(true))}>
									<Icon name="delete" />
									Delete {def.single.toLowerCase()}
								</button>
							</>
						)}
					</Pop>
				</div>
			</div>
			<div className="prof">
				<aside className="idc">
					<button className="ib idc-edit" onClick={() => setEditing(true)} aria-label="Edit all fields" title="Edit (E)">
						<Icon name="edit" />
					</button>
					{person(module) ? <span className={`av lg ${module === "accounts" ? "sq" : ""}`}>{initials(r.name)}</span> : <Icon name={def.icon} className="rv-mi" />}
					<div className="idc-n">{r.name}</div>
					{cardSub ? <div className="idc-s">{cardSub}</div> : null}
					{flow && at >= 0 ? (
						<div className="meter">
							<div className="meter-t">
								{steps.map((o, i) => (
									<i key={o.v} style={i <= at ? { background: optionColor(flow, r.data[flow.key]) ?? "var(--ink)" } : undefined} />
								))}
							</div>
							<div className="meter-l">
								<span>{String(r.data[flow.key])}</span>
								<span>
									{at + 1} of {steps.length}
								</span>
							</div>
						</div>
					) : null}
					<div className="idc-f">
						{pickers.map((f) => (
							<div key={f.key} className="prop">
								<span className="prop-l">{f.label}</span>
								<div className="prop-p">
									<Picker f={f} value={r.data[f.key]} onPick={(v) => save(f.key, v)} />
								</div>
							</div>
						))}
						{cardFields
							.filter((f) => showEmpty || !isEmpty(f))
							.map((f) => (
								<PropRow key={f.key} f={f} record={r} labels={d.labels} onSave={save} />
							))}
					</div>
					{emptyCount ? (
						<button className="rv-more" onClick={() => setShowEmpty(!showEmpty)}>
							<Icon name={showEmpty ? "expand_less" : "expand_more"} />
							{showEmpty ? "Hide empty fields" : `${emptyCount} empty ${emptyCount === 1 ? "field" : "fields"}`}
						</button>
					) : null}
				</aside>
				<div className="rv-main">
					<div className="rv-tabs">
						{tabs.map((t) => (
							<button key={t.k} className={tab === t.k ? "on" : ""} onClick={() => setTab(t.k)}>
								{t.label}
								{t.n ? <span className="num">{t.n}</span> : null}
							</button>
						))}
					</div>
					<div className="rv-col">
						{dupes.length ? (
							<div className="dupes">
								<Icon name="warning" />
								<span>Possible duplicate of</span>
								{dupes.map((x) => (
									<Link key={x.id} href={`/crm/${x.module}/${x.id}`}>
										{x.name}
									</Link>
								))}
								<span className="grow" />
								<button className="ib sm" onClick={() => setDupes([])} aria-label="Dismiss">
									<Icon name="close" />
								</button>
							</div>
						) : null}

						{tab === "overview" ? (
							<>
								{draft ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Draft message</h3>
											<div className="grow" />
											<Link className="btn sm" href={`/crm/messages/${draft.id}`}>
												<Icon name="edit" />
												Edit
											</Link>
											<button className="btn sm" onClick={async () => (await copy(String(draft.data.body ?? "")), toast("Message copied"))}>
												<Icon name="content_copy" />
												Copy
											</button>
										</div>
										<div className="draft-b">
											{draft.data.subject ? <h4>{String(draft.data.subject)}</h4> : null}
											<p>{String(draft.data.body ?? "")}</p>
										</div>
									</section>
								) : null}

								{isMsg ? (
									<section className="card2 doc">
										<div className="card2-h">
											<h3>Message</h3>
											<div className="grow" />
											{msgEdit ? (
												<>
													<button className="btn sm" onClick={() => setMsgEdit(null)}>
														Cancel
													</button>
													<button className="btn sm primary" onClick={async () => ((await saveMany({ subject: msgEdit.subject, body: msgEdit.body })).length ? null : setMsgEdit(null))}>
														Save
													</button>
												</>
											) : (
												<>
													<button className="btn sm" onClick={() => setMsgEdit({ subject: String(r.data.subject ?? ""), body: String(r.data.body ?? "") })}>
														<Icon name="edit" />
														Edit
													</button>
													{sendBits}
												</>
											)}
										</div>
										{msgEdit ? (
											<div className="doc-e">
												<input className="fin" value={msgEdit.subject} onChange={(e) => setMsgEdit({ ...msgEdit, subject: e.target.value })} />
												<textarea className="fin" autoFocus value={msgEdit.body} onChange={(e) => setMsgEdit({ ...msgEdit, body: e.target.value })} />
											</div>
										) : (
											<div className="doc-b">
												<div className="doc-s">{String(r.data.subject ?? "")}</div>
												{r.data.to ? <div className="doc-to">To {String(r.data.to)}</div> : null}
												<div className="doc-t">{String(r.data.body ?? "") || <span className="muted">Empty</span>}</div>
											</div>
										)}
									</section>
								) : null}

								{isMsg && d.offering ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Offering</h3>
											<span className="card2-n">
												for{" "}
												<Link href={`/crm/${d.offering.module}/${d.offering.recordId}`} className="ul">
													{d.offering.name}
												</Link>
											</span>
										</div>
										{d.offering.offer || d.offering.details ? (
											<div className="offer-b ro">
												{d.offering.offer ? <div className="offer-t">{d.offering.offer}</div> : null}
												{d.offering.details ? <div className="offer-d">{d.offering.details}</div> : null}
											</div>
										) : null}
										<Attachments files={d.offering.files} />
										{!d.offering.offer && !d.offering.details && !d.offering.files.length ? <div className="rnone">Nothing on the offering yet</div> : null}
									</section>
								) : null}


								{offerable ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Research</h3>
											<span className="card2-n">{findings.length || ""}</span>
										</div>
										<NotesBox kind="finding" notes={findings} onAdd={(b, s) => addNote("finding", b, s)} onDelete={delNote} onEdit={editNote} />
									</section>
								) : null}

								{module === "accounts" ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Contacts</h3>
											<span className="card2-n">{contacts.length || ""}</span>
											<div className="grow" />
											<Link className="btn sm" href={`/crm/contacts/new?${relFor("contacts")}`}>
												<Icon name="add" />
												Add
											</Link>
										</div>
										<RelRows rows={contacts} labels={d.labels} empty="No contacts" />
									</section>
								) : null}

								{module === "accounts" || module === "contacts" ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Deals</h3>
											<span className="card2-n">{deals.length || ""}</span>
											<div className="grow" />
											<Link className="btn sm" href={`/crm/deals/new?${relFor("deals")}`}>
												<Icon name="add" />
												Add
											</Link>
										</div>
										<RelRows rows={deals} labels={d.labels} empty="No deals" />
									</section>
								) : null}

								{!isMsg && !ACTIVITY_MODULES.includes(module) ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Up next</h3>
											<span className="card2-n">{openActs.length || ""}</span>
											<div className="grow" />
											<NewActivity />
										</div>
										<RelRows rows={openActs} labels={d.labels} empty="Nothing scheduled" />
									</section>
								) : null}

								{ACTIVITY_MODULES.includes(module) ? (
									<section className="card2">
										<div className="card2-h">
											<h3>Notes</h3>
											<span className="card2-n">{notes.length || ""}</span>
										</div>
										<NotesBox kind="note" notes={notes} onAdd={(b, s) => addNote("note", b, s)} onDelete={delNote} onEdit={editNote} />
									</section>
								) : null}

								<div className={split ? "rv-two" : "rv-stk"}>
									<div className="rv-stk">
										{detailSections.map((sec) => {
											const fields = sec.fields.filter((f) => showEmpty || !isEmpty(f));
											if (!fields.length) return null;
											return (
												<section key={sec.title} className="card2">
													<div className="card2-h">
														<h3>{sec.title}</h3>
													</div>
													<div className="dl">
														{fields.map((f) => (
															<PropRow key={f.key} f={f} record={r} labels={d.labels} onSave={save} row />
														))}
													</div>
												</section>
											);
										})}
									</div>
									<div className="rv-stk">
										{tagField ? (
											<section className="card2">
												<div className="card2-h">
													<h3>Tags</h3>
												</div>
												<div className="dl tags">
													<PropRow f={tagField} record={r} labels={d.labels} onSave={save} />
												</div>
											</section>
										) : null}
										{recent.length ? (
											<section className="card2">
												<div className="card2-h">
													<h3>Activity</h3>
													<div className="grow" />
													<button className="btn sm" onClick={() => setTab("timeline")}>
														All
													</button>
												</div>
												<div className="recent">
													{recent.map((t) => (
														<div key={t.id} className="recent-r">
															<span className="recent-w">{ago(t.createdAt)}</span>
															<span className="recent-x">{t.text}</span>
														</div>
													))}
												</div>
											</section>
										) : null}
									</div>
								</div>
							</>
						) : null}

						{tab === "intel" && person(module) ? <CrmIntel record={r} onSaved={reload} /> : null}

						{tab === "offering" && offerable ? (
							<>
								<section className="card2">
									<div className="card2-h">
										<h3>Sites and reports</h3>
										<div className="grow" />
										<Link className="btn sm" href={`/crm/offerings/new?related=${r.id}${r.data.industry ? `&industry=${encodeURIComponent(String(r.data.industry))}` : ""}`}>
											<Icon name="add" />
											New
										</Link>
									</div>
									<RelRows rows={madeOfferings} labels={d.labels} empty="Nothing made yet" />
								</section>
								<OfferingCard d={d} setD={setD} onSave={save} />
							</>
						) : null}
						{tab === "offering" && isOfferingRecord ? <OfferingCard d={d} setD={setD} onSave={save} filesOnly /> : null}

						{tab === "activities" ? (
							<section className="card2">
								<div className="card2-h">
									<h3>Activities</h3>
									<div className="grow" />
									<NewActivity />
								</div>
								<RelRows rows={[...openActs, ...acts.filter((x) => isClosed(x))]} labels={d.labels} empty="No activities" />
							</section>
						) : null}

						{tab === "messages" ? (
							<section className="card2">
								<div className="card2-h">
									<h3>Messages</h3>
									<div className="grow" />
									<button className="btn sm" onClick={newMsg}>
										<Icon name="add" />
										New
									</button>
								</div>
								<RelRows rows={msgs} labels={d.labels} empty="No messages" />
							</section>
						) : null}

						{tab === "notes" ? (
							<section className="card2">
								<NotesBox kind="note" notes={notes} onAdd={(b, s) => addNote("note", b, s)} onDelete={delNote} onEdit={editNote} />
							</section>
						) : null}

						{tab === "timeline" ? (
							<section className="card2">
								<Timeline d={d} />
							</section>
						) : null}
					</div>
				</div>
			</div>
			{converting ? <ConvertModal d={d} onClose={() => setConverting(false)} /> : null}
			{confirmDel ? <Confirm title={`Delete ${r.name}?`} action={`Delete ${def.single.toLowerCase()}`} onConfirm={del} onClose={() => setConfirmDel(false)} /> : null}
		</div>
	);
}
