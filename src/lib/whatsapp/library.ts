// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "../db";
import { cleanFileName, fileExt, MAX_FILE } from "../crmFiles";

// Files the owner sends to many leads (company profile, portfolio video), uploaded once. They belong to no record, so
// they never count as a lead's offering. Blobs in data/wa-library/<id><ext>, inside data/ like everything else.
const DIR = path.join(process.cwd(), "data", "wa-library");

type Row = { id: number; name: string; mime: string | null; size: number; created_at: number };
export type LibraryFile = { id: number; name: string; mime: string | null; size: number; createdAt: number; url: string };

const toFile = (r: Row): LibraryFile => ({ id: r.id, name: r.name, mime: r.mime, size: r.size, createdAt: r.created_at, url: `/api/whatsapp/library/${r.id}` });
const blobPath = (r: Pick<Row, "id" | "name">) => path.join(DIR, `${r.id}${fileExt(r.name)}`);

export function libraryFiles(): LibraryFile[] {
	return (db().prepare("SELECT * FROM wa_library ORDER BY created_at DESC, id DESC").all() as unknown as Row[]).map(toFile);
}

export function libraryFile(id: number): LibraryFile | null {
	const r = db().prepare("SELECT * FROM wa_library WHERE id = ?").get(id) as unknown as Row | undefined;
	return r ? toFile(r) : null;
}

export function addLibraryFile(name: string, mime: string, bytes: Buffer): LibraryFile | null {
	if (!bytes.length || bytes.length > MAX_FILE) return null;
	const clean = cleanFileName(name);
	const r = db().prepare("INSERT INTO wa_library (name, mime, size, created_at) VALUES (?, ?, ?, ?)").run(clean, mime || "application/octet-stream", bytes.length, Date.now());
	const id = Number(r.lastInsertRowid);
	mkdirSync(DIR, { recursive: true });
	writeFileSync(blobPath({ id, name: clean }), bytes);
	return libraryFile(id);
}

export function readLibraryBlob(id: number): { file: LibraryFile; bytes: Buffer } | null {
	const r = db().prepare("SELECT * FROM wa_library WHERE id = ?").get(id) as unknown as Row | undefined;
	if (!r) return null;
	try {
		return { file: toFile(r), bytes: readFileSync(blobPath(r)) };
	} catch {
		return null;
	}
}

export function deleteLibraryFile(id: number): boolean {
	const r = db().prepare("SELECT * FROM wa_library WHERE id = ?").get(id) as unknown as Row | undefined;
	if (!r) return false;
	rmSync(blobPath(r), { force: true });
	db().prepare("DELETE FROM wa_library WHERE id = ?").run(id);
	return true;
}
