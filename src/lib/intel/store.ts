// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { db } from "../db";
import type { Job, JobKind, JobStatus } from "./types";

// Snapshots: every collected result, keyed (maps:<query>|<location>, serp:<keyword>|<location>, site:<domain>), reused
// while fresh. Jobs: browser work queued for the browser worker (through the scraping proxy). A job
// for a key that is still fresh is never created.

export const TTL: Record<string, number> = { maps: 14 * 864e5, serp: 7 * 864e5, site: 14 * 864e5, lh: 14 * 864e5, place: 7 * 864e5 };

export function getSnap<T>(key: string): { data: T; at: number } | null {
	const r = db().prepare("SELECT json, at FROM intel_snaps WHERE key = ?").get(key) as { json: string; at: number } | undefined;
	return r ? { data: JSON.parse(r.json) as T, at: r.at } : null;
}

export function putSnap(key: string, kind: string, data: unknown) {
	db().prepare("INSERT INTO intel_snaps (key, kind, json, at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json, at = excluded.at").run(key, kind, JSON.stringify(data), Date.now());
}

export const fresh = (key: string) => {
	const s = db().prepare("SELECT at FROM intel_snaps WHERE key = ?").get(key) as { at: number } | undefined;
	const kind = key.split(":")[0];
	return !!s && Date.now() - s.at < (TTL[kind] ?? 7 * 864e5);
};

type Row = { id: number; kind: string; input: string; snap_key: string; status: string; error: string | null; created_at: number; started_at: number | null; finished_at: number | null };
const toJob = (r: Row): Job => ({
	id: r.id,
	kind: r.kind as JobKind,
	input: JSON.parse(r.input),
	snapKey: r.snap_key,
	status: r.status as JobStatus,
	error: r.error,
	createdAt: r.created_at,
	startedAt: r.started_at,
	finishedAt: r.finished_at,
});

/** The open (queued or running) job for a key, if any. */
export function openJob(key: string): Job | null {
	const r = db().prepare("SELECT * FROM intel_jobs WHERE snap_key = ? AND status IN ('queued','running') ORDER BY id DESC LIMIT 1").get(key) as unknown as Row | undefined;
	return r ? toJob(r) : null;
}

export function lastJob(key: string): Job | null {
	const r = db().prepare("SELECT * FROM intel_jobs WHERE snap_key = ? ORDER BY id DESC LIMIT 1").get(key) as unknown as Row | undefined;
	return r ? toJob(r) : null;
}

/** Queues browser work unless the result is fresh or already queued. Returns the open job, or null when cached. */
export function enqueue(kind: JobKind, input: Record<string, unknown>, key: string, force = false): Job | null {
	if (!force && fresh(key)) return null;
	const open = openJob(key);
	if (open) return open;
	const r = db().prepare("INSERT INTO intel_jobs (kind, input, snap_key, status, created_at) VALUES (?, ?, ?, 'queued', ?)").run(kind, JSON.stringify(input), key, Date.now());
	return getJob(Number(r.lastInsertRowid));
}

export function getJob(id: number): Job | null {
	const r = db().prepare("SELECT * FROM intel_jobs WHERE id = ?").get(id) as unknown as Row | undefined;
	return r ? toJob(r) : null;
}

/**
 * The worker takes the oldest queued job. A job running for over 20 minutes without a sign of life is assumed lost
 * and handed out again (the server worker renews it every 30 seconds while it works, see renewJob).
 */
export function claimJob(kinds: JobKind[]): Job | null {
	db().prepare("UPDATE intel_jobs SET status = 'queued' WHERE status = 'running' AND started_at < ?").run(Date.now() - 20 * 6e4);
	const r = db()
		.prepare(`SELECT * FROM intel_jobs WHERE status = 'queued' AND kind IN (${kinds.map(() => "?").join(",")}) ORDER BY id LIMIT 1`)
		.get(...kinds) as unknown as Row | undefined;
	if (!r) return null;
	db().prepare("UPDATE intel_jobs SET status = 'running', started_at = ? WHERE id = ?").run(Date.now(), r.id);
	return getJob(r.id);
}

export function finishJob(id: number, result: unknown, error?: string | null): Job | null {
	const j = getJob(id);
	if (!j) return null;
	if (error) db().prepare("UPDATE intel_jobs SET status = 'error', error = ?, finished_at = ? WHERE id = ?").run(error.slice(0, 1000), Date.now(), id);
	else {
		putSnap(j.snapKey, j.kind, j.kind === "maps" ? dedupeMaps(result) : result);
		db().prepare("UPDATE intel_jobs SET status = 'done', error = NULL, finished_at = ? WHERE id = ?").run(Date.now(), id);
	}
	return getJob(id);
}

/** The worker is still on this job: restart its 20-minute lease. */
export function renewJob(id: number) {
	db().prepare("UPDATE intel_jobs SET started_at = ? WHERE id = ? AND status = 'running'").run(Date.now(), id);
}

/** The worker is stopping mid-job (a redeploy): put the job back in the queue. */
export function releaseJob(id: number) {
	db().prepare("UPDATE intel_jobs SET status = 'queued', started_at = NULL WHERE id = ? AND status = 'running'").run(id);
}

// The worker polls every 15 seconds when idle and pings every 30 while it works; the last sign of life tells the
// screens whether it is running.
const g = globalThis as unknown as { __intelSeen?: number };
export const workerPing = () => void (g.__intelSeen = Date.now());

export function queueSize(): { queued: number; running: number; workerSeen: number | null } {
	const q = db().prepare("SELECT status, COUNT(*) AS n FROM intel_jobs WHERE status IN ('queued','running') GROUP BY status").all() as { status: string; n: number }[];
	return { queued: q.find((x) => x.status === "queued")?.n ?? 0, running: q.find((x) => x.status === "running")?.n ?? 0, workerSeen: g.__intelSeen ?? null };
}

/** Maps searches, newest first, for the Find screen. */
export function mapsSearchKeys(limit = 40): string[] {
	const fromJobs = (db().prepare("SELECT snap_key, MAX(id) AS m FROM intel_jobs WHERE kind = 'maps' GROUP BY snap_key ORDER BY m DESC LIMIT ?").all(limit) as { snap_key: string }[]).map((r) => r.snap_key);
	const fromSnaps = (db().prepare("SELECT key FROM intel_snaps WHERE kind = 'maps' ORDER BY at DESC LIMIT ?").all(limit) as { key: string }[]).map((r) => r.key);
	return [...new Set([...fromJobs, ...fromSnaps])].slice(0, limit);
}

/** Google's list can repeat a place as it scrolls: keep the first of each (same name and address), re-rank. */
function dedupeMaps(result: unknown): unknown {
	const r = result as { places?: { name: string; address: string | null; rank: number; sponsored?: boolean }[] };
	if (!r?.places) return result;
	const seen = new Set<string>();
	let rank = 0;
	const places = r.places.filter((p) => {
		const k = `${p.name.toLowerCase()}|${(p.address ?? "").toLowerCase().slice(0, 12)}`;
		if (!p.sponsored && seen.has(k)) return false;
		if (!p.sponsored) seen.add(k);
		return true;
	});
	for (const p of places) p.rank = p.sponsored ? 0 : ++rank;
	return { ...r, places };
}
