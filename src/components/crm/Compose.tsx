// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fieldOf, type Labels, type Values } from "@/lib/crmTypes";
import { api, FieldInput } from "./fields";
import { toast } from "./ux";

type Req = { prefill: Values; labels: Labels; onSaved?: () => void };
let show: ((r: Req) => void) | null = null;

/** Opens the new-message popup. `prefill` takes message fields (related, channel, to, subject, body). */
export function openCompose(prefill: Values = {}, labels: Labels = {}, onSaved?: () => void) {
	show?.({ prefill, labels, onSaved });
}

const F = (k: string) => fieldOf("messages", k)!;

/** Mounted once in the CRM layout; every "New message" opens it. */
export function ComposeHost() {
	const [req, setReq] = useState<Req | null>(null);
	useEffect(() => {
		show = setReq;
		return () => {
			show = null;
		};
	}, []);
	return req ? <Compose key={JSON.stringify(req.prefill)} req={req} onClose={() => setReq(null)} /> : null;
}

function Compose({ req, onClose }: { req: Req; onClose: () => void }) {
	const router = useRouter();
	const [v, setV] = useState<Values>({ status: "Draft", ...req.prefill });
	const [labels, setLabels] = useState<Labels>(req.labels);
	const [err, setErr] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);
	const set = (k: string) => (x: string | number | null, l?: { name: string; module: Labels[number]["module"] }) => {
		setV((p) => ({ ...p, [k]: x }));
		if (l && typeof x === "number") setLabels((p) => ({ ...p, [x]: l }));
	};
	useEffect(() => {
		const on = (e: KeyboardEvent) => {
			if (e.key !== "Escape" || document.querySelector(".compose .menu")) return;
			onClose();
		};
		window.addEventListener("keydown", on);
		return () => window.removeEventListener("keydown", on);
	}, [onClose]);

	const save = async () => {
		if (!String(v.subject ?? "").trim()) return setErr(["Add a subject"]);
		setBusy(true);
		const r = await api<{ record: { id: number } }>("/api/crm/records", "POST", { module: "messages", data: v });
		setBusy(false);
		if (!r.ok) return setErr(r.errors.map((e) => e.replace(/^\w+: /, "")));
		toast(v.status === "Sent" ? "Message saved" : "Draft saved");
		onClose();
		req.onSaved?.();
		router.refresh();
	};

	return (
		<>
			<div className="scrim" onClick={onClose} />
			<div
				className="modal compose"
				role="dialog"
				aria-modal="true"
				aria-label="New message"
				onKeyDown={(e) => {
					if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
				}}
			>
				<h3>New message</h3>
				<div className="f">
					<label>Subject</label>
					<FieldInput f={F("subject")} value={v.subject} labels={labels} onChange={set("subject")} autoFocus={!v.subject} />
				</div>
				<div className="f">
					<label>Related to</label>
					<FieldInput f={F("related")} value={v.related} labels={labels} onChange={set("related")} />
				</div>
				<div className="f two">
					<div>
						<label>Channel</label>
						<FieldInput f={F("channel")} value={v.channel} labels={labels} onChange={set("channel")} />
					</div>
					<div>
						<label>Status</label>
						<FieldInput f={F("status")} value={v.status} labels={labels} onChange={set("status")} />
					</div>
				</div>
				<div className="f">
					<label>To</label>
					<FieldInput f={F("to")} value={v.to} labels={labels} onChange={set("to")} />
				</div>
				<div className="f">
					<label>Body</label>
					<FieldInput f={F("body")} value={v.body} labels={labels} onChange={set("body")} autoFocus={!!v.subject} />
				</div>
				{err.length ? <div className="f e">{err.join(". ")}</div> : null}
				<div className="mf">
					<button className="btn" onClick={onClose}>
						Cancel
					</button>
					<button className="btn primary" disabled={busy} onClick={() => void save()} title="Ctrl+Enter">
						Save
					</button>
				</div>
			</div>
		</>
	);
}
