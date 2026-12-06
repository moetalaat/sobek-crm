// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "./db";
import { logChange } from "./crmLog";
import type { CrmFile } from "./crmTypes";

// Offering attachments: uploaded files live in data/crm-files/<id><ext>, links are just rows.
const DIR = path.join(process.cwd(), "data", "crm-files");
export const MAX_FILE = 25 * 1024 * 1024;

type Row = { id: number; record_id: number; kind: string; name: string; url: string | null; mime: string | null; size: number | null; created_at: number };
const toFile = (r: Row): CrmFile => ({
	id: r.id,
	recordId: r.record_id,
	kind: r.kind === "link" ? "link" : "file",
	name: r.name,
	url: r.kind === "link" ? r.url : `/api/crm/files/${r.id}`,
	mime: r.mime,
	size: r.size,
	createdAt: r.created_at,
});

/** A file's extension as stored on disk (".pdf"), or "" when it has none or an odd one. */
export const fileExt = (name: string) => (path.extname(name).toLowerCase().match(/^\.[a-z0-9]{1,8}$/) ?? [""])[0];
/** An uploaded file's name made safe to keep and to send on. */
export const cleanFileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 200) || "file";
const blobPath = (r: Pick<Row, "id" | "name">) => path.join(DIR, `${r.id}${fileExt(r.name)}`);

export function filesOf(recordId: number): CrmFile[] {
	return (db().prepare("SELECT * FROM crm_files WHERE record_id = ? ORDER BY created_at, id").all(recordId) as unknown as Row[]).map(toFile);
}

function touch(recordId: number, text: string) {
	const now = Date.now();
	db().prepare("UPDATE crm_records SET updated_at = ? WHERE id = ?").run(now, recordId);
	logChange(recordId, text, null, now);
}

export function addLink(recordId: number, url: string, name?: string | null): CrmFile | null {
	let u = url.trim();
	if (!u) return null;
	if (!/^[a-z]+:\/\//i.test(u)) u = `https://${u}`;
	const label = (name?.trim() || u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")).slice(0, 300);
	const r = db().prepare("INSERT INTO crm_files (record_id, kind, name, url, created_at) VALUES (?, 'link', ?, ?, ?)").run(recordId, label, u.slice(0, 2000), Date.now());
	touch(recordId, `Offering link added: ${label}`);
	return getFile(Number(r.lastInsertRowid));
}

export function addFile(recordId: number, name: string, mime: string, bytes: Buffer): CrmFile | null {
	if (!bytes.length || bytes.length > MAX_FILE) return null;
	const clean = cleanFileName(name);
	const r = db().prepare("INSERT INTO crm_files (record_id, kind, name, mime, size, created_at) VALUES (?, 'file', ?, ?, ?, ?)").run(recordId, clean, mime || "application/octet-stream", bytes.length, Date.now());
	const id = Number(r.lastInsertRowid);
	mkdirSync(DIR, { recursive: true });
	writeFileSync(blobPath({ id, name: clean }), bytes);
	touch(recordId, `Offering file added: ${clean}`);
	return getFile(id);
}

export function getFile(id: number): CrmFile | null {
	const r = db().prepare("SELECT * FROM crm_files WHERE id = ?").get(id) as unknown as Row | undefined;
	return r ? toFile(r) : null;
}

export function readBlob(id: number): { file: CrmFile; bytes: Buffer } | null {
	const r = db().prepare("SELECT * FROM crm_files WHERE id = ? AND kind = 'file'").get(id) as unknown as Row | undefined;
	if (!r) return null;
	try {
		return { file: toFile(r), bytes: readFileSync(blobPath(r)) };
	} catch {
		return null;
	}
}

export function renameFile(id: number, name: string) {
	const n = name.trim().slice(0, 300);
	if (n) db().prepare("UPDATE crm_files SET name = ? WHERE id = ? AND kind = 'link'").run(n, id);
}

export function deleteFile(id: number) {
	const r = db().prepare("SELECT * FROM crm_files WHERE id = ?").get(id) as unknown as Row | undefined;
	if (!r) return;
	if (r.kind === "file") rmSync(blobPath(r), { force: true });
	db().prepare("DELETE FROM crm_files WHERE id = ?").run(id);
	touch(r.record_id, `Offering ${r.kind} removed: ${r.name}`);
}

/** Before a record is deleted: its blobs go too (rows cascade). */
export function dropBlobs(recordId: number) {
	for (const r of db().prepare("SELECT * FROM crm_files WHERE record_id = ? AND kind = 'file'").all(recordId) as unknown as Row[]) rmSync(blobPath(r), { force: true });
}
