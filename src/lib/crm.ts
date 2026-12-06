// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { db } from "./db";
import { dropBlobs, filesOf } from "./crmFiles";
import { actingAsAgent, logActivity, logChange } from "./crmLog";
import { waLine } from "./whatsapp/store";
import {
	display,
	fieldOf,
	fieldsOf,
	isModule,
	joinTags,
	READY_STATUS,
	splitTags,
	MODULE_KEYS,
	MODULES,
	recordName,
	type CrmRecord,
	type Labels,
	type ModuleKey,
	type Note,
	type Offering,
	OFFER_MODULES,
	type RecordDetail,
	type TimelineItem,
	type Values,
} from "./crmTypes";

type Row = { id: number; module: string; data: string; created_at: number; updated_at: number };

function toRec(r: Row): CrmRecord {
	const mod = r.module as ModuleKey;
	const data = JSON.parse(r.data) as Values;
	return { id: r.id, module: mod, data, name: recordName(mod, data), createdAt: r.created_at, updatedAt: r.updated_at };
}

export function listRecords(module?: ModuleKey): CrmRecord[] {
	const rows = module
		? db().prepare("SELECT * FROM crm_records WHERE module = ? ORDER BY created_at DESC, id DESC").all(module)
		: db().prepare("SELECT * FROM crm_records ORDER BY created_at DESC, id DESC").all();
	return (rows as unknown as Row[]).map(toRec);
}

export function getRecord(id: number): CrmRecord | null {
	const r = db().prepare("SELECT * FROM crm_records WHERE id = ?").get(id) as unknown as Row | undefined;
	return r ? toRec(r) : null;
}

const lookupKeys = (m: ModuleKey) => fieldsOf(m).filter((f) => f.type === "lookup").map((f) => f.key);

/** Names for every lookup value in these records. */
export function labelsFor(records: CrmRecord[]): Labels {
	const ids = new Set<number>();
	for (const r of records) for (const k of lookupKeys(r.module)) if (typeof r.data[k] === "number") ids.add(r.data[k] as number);
	const out: Labels = {};
	for (const id of ids) {
		const r = getRecord(id);
		if (r) out[id] = { name: r.name, module: r.module };
	}
	return out;
}

// ---------- validation ----------

export type Clean = { data: Values; errors: string[] };

/** Validates and normalises input against the module's fields. Unknown keys are errors, so MCP callers learn the schema. */
export function clean(module: ModuleKey, input: Record<string, unknown>): Clean {
	const data: Values = {};
	const errors: string[] = [];
	for (const [k, raw] of Object.entries(input)) {
		const f = fieldOf(module, k);
		if (!f) {
			errors.push(`${k}: not a ${MODULES[module].single} field`);
			continue;
		}
		if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
			data[k] = null;
			continue;
		}
		const s = String(raw).trim();
		switch (f.type) {
			case "select": {
				const hit = f.options!.find((o) => o.v.toLowerCase() === s.toLowerCase());
				if (hit) data[k] = hit.v;
				else errors.push(`${k}: "${s}" is not one of ${f.options!.map((o) => o.v).join(", ")}`);
				break;
			}
			case "number":
			case "currency": {
				const n = typeof raw === "number" ? raw : Number(s.replace(/[$,\s]/g, ""));
				if (Number.isFinite(n)) data[k] = n;
				else errors.push(`${k}: not a number`);
				break;
			}
			case "date":
				if (/^\d{4}-\d{2}-\d{2}$/.test(s)) data[k] = s;
				else errors.push(`${k}: use YYYY-MM-DD`);
				break;
			case "datetime": {
				const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
				if (m) data[k] = `${m[1]}T${m[2]}`;
				else errors.push(`${k}: use YYYY-MM-DDTHH:mm`);
				break;
			}
			case "lookup": {
				const id = Number(raw);
				const target = Number.isInteger(id) ? getRecord(id) : null;
				if (target && f.to!.includes(target.module)) data[k] = id;
				else errors.push(`${k}: needs the id of a ${f.to!.join(" / ")} record`);
				break;
			}
			case "tags":
				data[k] = joinTags(splitTags(raw)) || null;
				break;
			case "url":
				data[k] = /^[a-z]+:\/\//i.test(s) ? s.slice(0, 1000) : `https://${s.replace(/^\/+/, "")}`.slice(0, 1000);
				break;
			case "email":
				data[k] = s.toLowerCase().slice(0, 320);
				break;
			case "textarea":
				data[k] = String(raw).slice(0, 50000);
				break;
			default:
				data[k] = s.slice(0, 1000);
		}
	}
	return { data, errors };
}

const log = (id: number, text: string, at?: number, detail?: string | null) => logChange(id, text, detail ?? null, at);

// ---------- write ----------

const NEEDS_OFFERING = "status: Add an offering first";
// Only the owner sends (WhatsApp from the message page, anything else by hand), so only the owner marks a message Sent.
const OWNER_SENDS = "status: Only the owner sets Sent, once they have sent it. Leave the message Draft or Ready.";

/** A lead has an offering once a site, report or similar is logged for it, or a file or link is attached. */
export function hasOffering(id: number): boolean {
	return filesOf(id).length > 0 || relatedTo(id).some((r) => r.module === "offerings" && r.data.status !== "Shelved");
}

export function createRecord(module: ModuleKey, input: Record<string, unknown>): { record: CrmRecord | null; errors: string[] } {
	const { data, errors } = clean(module, input);
	if (module === "leads" && data.status === READY_STATUS) errors.push(NEEDS_OFFERING);
	if (module === "messages" && data.status === "Sent" && actingAsAgent()) errors.push(OWNER_SENDS);
	for (const f of fieldsOf(module)) if (f.required && (data[f.key] === null || data[f.key] === undefined)) errors.push(`${f.key}: required`);
	if (errors.length) return { record: null, errors };
	const def = MODULES[module];
	// Sensible starting values, as CRMs fill a picklist's first option.
	const first = (k: string) => fieldOf(module, k)?.options?.[0]?.v ?? null;
	if (def.kanban && data[def.kanban] == null && module !== "accounts") data[def.kanban] = first(def.kanban);
	if (module === "tasks" && data.priority == null) data.priority = "Normal";
	const now = Date.now();
	const r = db().prepare("INSERT INTO crm_records (module, data, created_at, updated_at) VALUES (?, ?, ?, ?)").run(module, JSON.stringify(data), now, now);
	const id = Number(r.lastInsertRowid);
	log(id, `${def.single} created`, now);
	return { record: getRecord(id), errors: [] };
}

export function updateRecord(id: number, input: Record<string, unknown>): { record: CrmRecord | null; errors: string[] } {
	const before = getRecord(id);
	if (!before) return { record: null, errors: [`No record ${id}`] };
	const { data, errors } = clean(before.module, input);
	if (before.module === "leads" && data.status === READY_STATUS && before.data.status !== READY_STATUS && !hasOffering(id)) errors.push(NEEDS_OFFERING);
	if (before.module === "messages" && data.status === "Sent" && before.data.status !== "Sent" && actingAsAgent()) errors.push(OWNER_SENDS);
	for (const [k, v] of Object.entries(data)) if (v === null && fieldOf(before.module, k)?.required) errors.push(`${k}: required`);
	if (errors.length) return { record: before, errors };
	const next: Values = { ...before.data, ...data };
	for (const k of Object.keys(next)) if (next[k] === null) delete next[k];
	const labels = labelsFor([{ ...before, data: next }]);
	let changed = false;
	for (const [k, v] of Object.entries(data)) {
		const was = before.data[k] ?? null;
		if (was === v) continue;
		changed = true;
		const f = fieldOf(before.module, k)!;
		if (v === null) log(id, `${f.label} cleared`);
		else if (f.type === "textarea") log(id, `${f.label} updated`);
		else log(id, `${f.label} set to ${display(f, v, labels)}`);
	}
	if (!changed) return { record: before, errors: [] };
	db().prepare("UPDATE crm_records SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(next), Date.now(), id);
	return { record: getRecord(id), errors: [] };
}

/** Deletes records and clears lookups that pointed at them. */
export function deleteRecords(ids: number[]) {
	const del = db().prepare("DELETE FROM crm_records WHERE id = ?");
	for (const id of ids) {
		for (const r of relatedTo(id)) {
			const d = { ...r.data };
			for (const k of lookupKeys(r.module)) if (d[k] === id) delete d[k];
			db().prepare("UPDATE crm_records SET data = ? WHERE id = ?").run(JSON.stringify(d), r.id);
		}
		const gone = getRecord(id);
		if (gone) logActivity(id, gone.module, gone.name, `${MODULES[gone.module].single} deleted`);
		dropBlobs(id);
		del.run(id);
	}
}

// ---------- notes, timeline, related ----------

type NoteRow = { id: number; record_id: number; kind: string; body: string; source: string | null; created_at: number };
const toNote = (n: NoteRow): Note => ({ id: n.id, recordId: n.record_id, kind: n.kind === "finding" ? "finding" : "note", body: n.body, source: n.source, createdAt: n.created_at });

export function notesOf(id: number): Note[] {
	return (db().prepare("SELECT * FROM crm_notes WHERE record_id = ? ORDER BY created_at DESC, id DESC").all(id) as unknown as NoteRow[]).map(toNote);
}

/** A note's source link: trimmed, blank is none, and a bare address gets https://. */
export function cleanSource(source?: string | null): string | null {
	const s = source?.trim() || null;
	return s && !/^[a-z]+:\/\//i.test(s) ? `https://${s}` : s;
}

export function addNote(id: number, kind: "note" | "finding", body: string, source?: string | null): Note | null {
	const b = body.trim().slice(0, 20000);
	if (!b || !getRecord(id)) return null;
	const src = cleanSource(source);
	const now = Date.now();
	const r = db().prepare("INSERT INTO crm_notes (record_id, kind, body, source, created_at) VALUES (?, ?, ?, ?, ?)").run(id, kind, b, src, now);
	db().prepare("UPDATE crm_records SET updated_at = ? WHERE id = ?").run(now, id);
	log(id, kind === "finding" ? "Finding added" : "Note added", now, b);
	const n = db().prepare("SELECT * FROM crm_notes WHERE id = ?").get(Number(r.lastInsertRowid)) as unknown as NoteRow;
	return toNote(n);
}

export function updateNote(noteId: number, body: string, source?: string | null) {
	const b = body.trim().slice(0, 20000);
	const n = db().prepare("SELECT record_id, kind, body, source FROM crm_notes WHERE id = ?").get(noteId) as { record_id: number; kind: string; body: string; source: string | null } | undefined;
	if (!b || !n) return;
	const src = source === undefined ? n.source : cleanSource(source);
	if (n.body === b && n.source === src) return;
	db().prepare("UPDATE crm_notes SET body = ?, source = ? WHERE id = ?").run(b, src, noteId);
	log(n.record_id, n.kind === "finding" ? "Finding edited" : "Note edited", undefined, b);
}

export function deleteNote(noteId: number) {
	const n = db().prepare("SELECT record_id, kind, body FROM crm_notes WHERE id = ?").get(noteId) as { record_id: number; kind: string; body: string } | undefined;
	db().prepare("DELETE FROM crm_notes WHERE id = ?").run(noteId);
	if (n) log(n.record_id, n.kind === "finding" ? "Finding removed" : "Note removed", undefined, n.body);
}

export function timelineOf(id: number): TimelineItem[] {
	return (
		db().prepare("SELECT * FROM crm_timeline WHERE record_id = ? ORDER BY created_at DESC, id DESC").all(id) as { id: number; record_id: number; text: string; created_at: number; actor: string | null; detail: string | null }[]
	).map((t) => ({ id: t.id, recordId: t.record_id, text: t.text, createdAt: t.created_at, actor: t.actor, detail: t.detail }));
}

/** Records whose lookup fields point at this one (contacts of an account, tasks related to a lead...). */
export function relatedTo(id: number): CrmRecord[] {
	return (
		db()
			.prepare(
				`SELECT * FROM crm_records WHERE json_extract(data, '$.related') = ?1 OR json_extract(data, '$.account') = ?1 OR json_extract(data, '$.contact') = ?1
				 ORDER BY created_at DESC, id DESC`,
			)
			.all(id) as unknown as Row[]
	).map(toRec);
}

export function detail(id: number): RecordDetail | null {
	const record = getRecord(id);
	if (!record) return null;
	const related = relatedTo(id);
	// Related lists go one level deep.
	const ids = (db().prepare("SELECT id FROM crm_records WHERE module = ? ORDER BY created_at DESC, id DESC").all(record.module) as { id: number }[]).map((r) => r.id);
	const i = ids.indexOf(id);
	let offering: Offering | null = null;
	const about = record.module === "messages" && typeof record.data.related === "number" ? getRecord(record.data.related) : null;
	if (about && OFFER_MODULES.includes(about.module))
		offering = { recordId: about.id, module: about.module, name: about.name, offer: (about.data.offer as string) ?? null, details: (about.data.offerDetails as string) ?? null, files: filesOf(about.id) };
	return {
		record,
		files: filesOf(id),
		offering,
		notes: notesOf(id),
		timeline: timelineOf(id),
		related,
		labels: labelsFor([record, ...related]),
		prev: i > 0 ? ids[i - 1] : null,
		next: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null,
		...(record.module === "messages" ? { whatsapp: waLine(id) } : {}),
	};
}

/** Ids of records that have been worked on: a note, a finding, or any related activity/message. */
export function touchedIds(): Set<number> {
	const s = new Set<number>();
	for (const r of db().prepare("SELECT DISTINCT record_id AS id FROM crm_notes UNION SELECT DISTINCT record_id FROM crm_files").all() as { id: number }[]) s.add(r.id);
	for (const r of listRecords()) for (const k of lookupKeys(r.module)) if (typeof r.data[k] === "number") s.add(r.data[k] as number);
	return s;
}

export function counts(niche?: string | null): Record<ModuleKey, number> {
	const out = Object.fromEntries(MODULE_KEYS.map((m) => [m, 0])) as Record<ModuleKey, number>;
	if (niche) {
		const ids = nicheIds(niche);
		for (const r of listRecords()) if (ids.has(r.id)) out[r.module]++;
		return out;
	}
	for (const r of db().prepare("SELECT module, COUNT(*) AS n FROM crm_records GROUP BY module").all() as { module: string; n: number }[]) if (isModule(r.module)) out[r.module] = r.n;
	return out;
}

// ---------- niche scope ----------

/** Every niche in use, spelled the way it was first entered, case-insensitively grouped. */
export function niches(): string[] {
	const seen = new Map<string, string>();
	for (const r of listRecords()) {
		const n = typeof r.data.industry === "string" ? r.data.industry.trim() : "";
		if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
	}
	return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Ids of records in a niche: their own Niche field, or inherited from what they point at (a task's lead, a deal's account). */
export function nicheIds(niche: string): Set<number> {
	const want = niche.trim().toLowerCase();
	const all = listRecords();
	const byId = new Map(all.map((r) => [r.id, r]));
	const of = (r: CrmRecord, depth = 0): string | null => {
		const own = typeof r.data.industry === "string" ? r.data.industry.trim().toLowerCase() : "";
		if (own) return own;
		if (depth > 2) return null;
		for (const k of ["related", "account", "contact"]) {
			const t = typeof r.data[k] === "number" ? byId.get(r.data[k] as number) : null;
			const n = t ? of(t, depth + 1) : null;
			if (n) return n;
		}
		return null;
	};
	return new Set(all.filter((r) => of(r) === want).map((r) => r.id));
}

// ---------- search & duplicates ----------

export function search(q: string, modules: ModuleKey[] = [...MODULE_KEYS], limit = 20): CrmRecord[] {
	const s = q.trim().toLowerCase();
	if (!s) return [];
	const hits = listRecords().filter((r) => modules.includes(r.module) && `${r.name} ${Object.values(r.data).join(" ")}`.toLowerCase().includes(s));
	// Name matches first.
	hits.sort((a, b) => Number(!a.name.toLowerCase().includes(s)) - Number(!b.name.toLowerCase().includes(s)));
	return hits.slice(0, limit);
}

const norm = (v: unknown) =>
	String(v ?? "")
		.toLowerCase()
		.replace(/^https?:\/\/(www\.)?/, "")
		.replace(/[/?#].*$/, (m) => (m.startsWith("/") ? m.replace(/\/+$/, "") : ""))
		.trim();

/** Existing leads/contacts/accounts that look like the same person or business. */
export function duplicates(module: ModuleKey, data: Values, exceptId?: number): CrmRecord[] {
	const keys = ["email", "phone", "website", "linkedin", "instagram", "facebook", "tiktok", "google"];
	const mine = keys.map((k) => [k, norm(data[k])] as const).filter(([, v]) => v.length > 3);
	const company = norm(module === "accounts" ? data.name : data.company);
	return listRecords().filter((r) => {
		if (r.id === exceptId || !["leads", "contacts", "accounts"].includes(r.module)) return false;
		if (mine.some(([k, v]) => norm(r.data[k]) === v)) return true;
		if (company.length > 2 && (module === "accounts" || r.module === "accounts")) {
			const theirs = norm(r.module === "accounts" ? r.data.name : r.data.company);
			return theirs === company;
		}
		return false;
	});
}

// ---------- lead conversion ----------

/** Lead conversion: the lead becomes a contact under an account (existing one with the same name is reused), optionally
 * with a deal. Notes, findings, timeline and anything related to the lead move to the contact, then the lead is removed. */
export function convertLead(id: number, deal?: { name?: string; amount?: number | null; stage?: string; closingDate?: string | null } | null) {
	const lead = getRecord(id);
	if (!lead || lead.module !== "leads") return { errors: ["Not a lead"] };
	const d = lead.data;
	let accountId: number | null = null;
	if (d.company) {
		const existing = listRecords("accounts").find((a) => norm(a.data.name) === norm(d.company));
		if (existing) accountId = existing.id;
		else {
			const a = createRecord("accounts", { name: d.company, website: d.website, industry: d.industry, phone: null, city: d.city, country: d.country, type: "Prospect" });
			accountId = a.record?.id ?? null;
		}
	}
	const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => d[k] != null).map((k) => [k, d[k]]));
	const c = createRecord("contacts", {
		...pick(["firstName", "lastName", "title", "email", "phone", "source", "linkedin", "instagram", "facebook", "x", "city", "country", "description", "offer", "offerDetails", "industry"]),
		...(accountId ? { account: accountId } : {}),
	});
	if (!c.record) return { errors: c.errors };
	const contactId = c.record.id;
	let dealId: number | null = null;
	if (deal) {
		const r = createRecord("deals", {
			name: deal.name || `${d.company || lead.name} deal`,
			amount: deal.amount ?? null,
			stage: deal.stage || "Qualification",
			closingDate: deal.closingDate ?? null,
			source: d.source ?? null,
			industry: d.industry ?? null,
			...(accountId ? { account: accountId } : {}),
			contact: contactId,
		});
		if (r.errors.length) return { errors: r.errors };
		dealId = r.record?.id ?? null;
	}
	const conn = db();
	conn.prepare("UPDATE crm_notes SET record_id = ? WHERE record_id = ?").run(contactId, id);
	conn.prepare("UPDATE crm_timeline SET record_id = ? WHERE record_id = ?").run(contactId, id);
	conn.prepare("UPDATE crm_files SET record_id = ? WHERE record_id = ?").run(contactId, id);
	for (const r of relatedTo(id)) {
		const nd = { ...r.data };
		for (const k of lookupKeys(r.module)) if (nd[k] === id) nd[k] = contactId;
		conn.prepare("UPDATE crm_records SET data = ? WHERE id = ?").run(JSON.stringify(nd), r.id);
	}
	logActivity(id, "leads", lead.name, "Lead converted to contact");
	conn.prepare("DELETE FROM crm_records WHERE id = ?").run(id);
	log(contactId, `Converted from lead${accountId ? ` with account ${getRecord(accountId)?.name}` : ""}${dealId ? ` and deal ${getRecord(dealId)?.name}` : ""}`);
	return { errors: [] as string[], contactId, accountId, dealId };
}
