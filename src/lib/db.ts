// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

// One SQLite file for everything: CRM records, notes, timeline, files, the activity feed and the prospecting cache.
const g = globalThis as unknown as { __crmdb?: DatabaseSync };

export function db(): DatabaseSync {
	if (g.__crmdb) return g.__crmdb;
	const dir = path.join(process.cwd(), "data");
	mkdirSync(dir, { recursive: true });
	const d = new DatabaseSync(process.env.DB_PATH || path.join(dir, "crm.db"));
	d.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA foreign_keys = ON;
		CREATE TABLE IF NOT EXISTS crm_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			module TEXT NOT NULL,
			data TEXT NOT NULL DEFAULT '{}',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS crm_records_module ON crm_records(module);
		CREATE TABLE IF NOT EXISTS crm_notes (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			record_id INTEGER NOT NULL REFERENCES crm_records(id) ON DELETE CASCADE,
			kind TEXT NOT NULL DEFAULT 'note',
			body TEXT NOT NULL,
			source TEXT,
			created_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS crm_notes_record ON crm_notes(record_id);
		CREATE TABLE IF NOT EXISTS crm_timeline (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			record_id INTEGER NOT NULL REFERENCES crm_records(id) ON DELETE CASCADE,
			text TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			actor TEXT,
			detail TEXT
		);
		CREATE INDEX IF NOT EXISTS crm_timeline_record ON crm_timeline(record_id);
		CREATE TABLE IF NOT EXISTS crm_files (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			record_id INTEGER NOT NULL REFERENCES crm_records(id) ON DELETE CASCADE,
			kind TEXT NOT NULL,
			name TEXT NOT NULL,
			url TEXT,
			mime TEXT,
			size INTEGER,
			created_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS crm_files_record ON crm_files(record_id);
		CREATE TABLE IF NOT EXISTS crm_activity (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			at INTEGER NOT NULL,
			actor TEXT NOT NULL,
			record_id INTEGER,
			module TEXT NOT NULL,
			record_name TEXT NOT NULL,
			text TEXT NOT NULL,
			detail TEXT
		);
		CREATE INDEX IF NOT EXISTS crm_activity_record ON crm_activity(record_id);
		CREATE TABLE IF NOT EXISTS intel_jobs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			kind TEXT NOT NULL,
			input TEXT NOT NULL,
			snap_key TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'queued',
			error TEXT,
			created_at INTEGER NOT NULL,
			started_at INTEGER,
			finished_at INTEGER
		);
		CREATE INDEX IF NOT EXISTS intel_jobs_status ON intel_jobs(status);
		CREATE TABLE IF NOT EXISTS intel_snaps (
			key TEXT PRIMARY KEY,
			kind TEXT NOT NULL,
			json TEXT NOT NULL,
			at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS intel_markets (
			record_id INTEGER PRIMARY KEY REFERENCES crm_records(id) ON DELETE CASCADE,
			niche TEXT NOT NULL,
			area TEXT NOT NULL,
			location TEXT NOT NULL,
			started_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS intel_analyses (
			record_id INTEGER PRIMARY KEY REFERENCES crm_records(id) ON DELETE CASCADE,
			niche TEXT NOT NULL,
			location TEXT NOT NULL,
			keywords TEXT NOT NULL,
			self_key TEXT,
			started_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS app_settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS oauth_clients (
			id TEXT PRIMARY KEY,
			name TEXT,
			meta TEXT NOT NULL,
			created_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS oauth_codes (
			hash TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			redirect_uri TEXT NOT NULL,
			challenge TEXT NOT NULL,
			scope TEXT,
			resource TEXT,
			expires_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS oauth_tokens (
			hash TEXT PRIMARY KEY,
			kind TEXT NOT NULL,
			client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
			scope TEXT,
			resource TEXT,
			expires_at INTEGER NOT NULL,
			created_at INTEGER NOT NULL,
			last_used INTEGER
		);
		CREATE INDEX IF NOT EXISTS oauth_tokens_client ON oauth_tokens(client_id);
		CREATE TABLE IF NOT EXISTS assistant_chats (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			title TEXT NOT NULL,
			provider TEXT NOT NULL DEFAULT 'anthropic',
			model TEXT NOT NULL DEFAULT '',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS assistant_messages (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			chat_id INTEGER NOT NULL REFERENCES assistant_chats(id) ON DELETE CASCADE,
			role TEXT NOT NULL,
			content TEXT NOT NULL,
			created_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS assistant_messages_chat ON assistant_messages(chat_id);
		CREATE TABLE IF NOT EXISTS wa_messages (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			dir TEXT NOT NULL,
			batch INTEGER,
			wa_id TEXT UNIQUE,
			jid TEXT,
			number TEXT NOT NULL,
			message_id INTEGER,
			record_id INTEGER,
			kind TEXT NOT NULL,
			file_name TEXT,
			status TEXT NOT NULL,
			error TEXT,
			at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS wa_messages_message ON wa_messages(message_id);
		CREATE INDEX IF NOT EXISTS wa_messages_number ON wa_messages(number);
		CREATE INDEX IF NOT EXISTS wa_messages_jid ON wa_messages(jid);
		CREATE TABLE IF NOT EXISTS wa_library (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			mime TEXT,
			size INTEGER NOT NULL,
			created_at INTEGER NOT NULL
		);
	`);
	// Chats made before providers existed were all Anthropic.
	const chatCols = (d.prepare("PRAGMA table_info(assistant_chats)").all() as { name: string }[]).map((c) => c.name);
	if (!chatCols.includes("provider")) d.exec("ALTER TABLE assistant_chats ADD COLUMN provider TEXT NOT NULL DEFAULT 'anthropic'");
	if (!chatCols.includes("model")) d.exec("ALTER TABLE assistant_chats ADD COLUMN model TEXT NOT NULL DEFAULT ''");
	g.__crmdb = d;
	return d;
}
