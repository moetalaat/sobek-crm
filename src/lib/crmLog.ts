// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { BRAND } from "@/brand";
import { db } from "./db";
import { recordName, type ActivityItem, type ModuleKey, type Values } from "./crmTypes";

// Who did what in the CRM. Every change runs inside an actor context: the MCP endpoint runs as BRAND.agent, the
// screens as BRAND.owner (the default). Each change goes to the record's timeline and to crm_activity, the global feed,
// which keeps the record's name so entries survive the record being deleted.

const store = new AsyncLocalStorage<string>();
export const DEFAULT_ACTOR = BRAND.owner;
export const currentActor = () => store.getStore() ?? DEFAULT_ACTOR;
export function asActor<T>(actor: string, fn: () => T): T {
	return store.run(actor, fn);
}
/** True inside the agent's context (MCP or the built-in assistant), whatever name the brand gives it. */
export const actingAsAgent = () => store.getStore() === BRAND.agent;

/** Logs a change on a record: its timeline plus the global activity feed. */
export function logChange(recordId: number, text: string, detail: string | null = null, at = Date.now()) {
	const actor = currentActor();
	const r = db().prepare("SELECT module, data FROM crm_records WHERE id = ?").get(recordId) as { module: string; data: string } | undefined;
	const d = detail ? detail.slice(0, 600) : null;
	db().prepare("INSERT INTO crm_timeline (record_id, text, created_at, actor, detail) VALUES (?, ?, ?, ?, ?)").run(recordId, text, at, actor, d);
	if (r) logActivity(recordId, r.module as ModuleKey, recordName(r.module as ModuleKey, JSON.parse(r.data) as Values), text, d, at);
}

/** Feed only (for a record that is about to be removed). */
export function logActivity(recordId: number | null, module: ModuleKey, name: string, text: string, detail: string | null = null, at = Date.now()) {
	db().prepare("INSERT INTO crm_activity (at, actor, record_id, module, record_name, text, detail) VALUES (?, ?, ?, ?, ?, ?, ?)").run(at, currentActor(), recordId, module, name, text, detail);
}

type Row = { id: number; at: number; actor: string; record_id: number | null; module: string; record_name: string; text: string; detail: string | null; alive: number };

export function listActivity(opts: { before?: number; actor?: string; module?: string; q?: string; limit?: number; ids?: Set<number> } = {}): ActivityItem[] {
	const where: string[] = [];
	const args: (string | number)[] = [];
	const add = (sql: string, v: string | number | undefined) => {
		if (v === undefined || v === "") return;
		where.push(sql);
		args.push(v);
	};
	add("a.id < ?", opts.before);
	add("a.actor = ?", opts.actor);
	add("a.module = ?", opts.module);
	if (opts.ids) where.push(`a.record_id IN (${[...opts.ids].join(",") || "0"})`);
	if (opts.q) {
		where.push("(a.record_name LIKE ? OR a.text LIKE ? OR a.detail LIKE ?)");
		const like = `%${opts.q}%`;
		args.push(like, like, like);
	}
	const rows = db()
		.prepare(
			`SELECT a.*, EXISTS(SELECT 1 FROM crm_records r WHERE r.id = a.record_id) AS alive FROM crm_activity a
			 ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY a.id DESC LIMIT ?`,
		)
		.all(...args, Math.min(opts.limit ?? 100, 500)) as unknown as Row[];
	return rows.map((r) => ({
		id: r.id,
		at: r.at,
		actor: r.actor,
		recordId: r.alive ? r.record_id : null,
		module: r.module as ModuleKey,
		recordName: r.record_name,
		text: r.text,
		detail: r.detail,
	}));
}

export function activityActors(): string[] {
	return (db().prepare("SELECT DISTINCT actor FROM crm_activity ORDER BY actor").all() as { actor: string }[]).map((r) => r.actor);
}
