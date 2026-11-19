// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { getRecord } from "../crm";
import { enqueue, getSnap, lastJob, openJob } from "./store";
import { norm, serpKey, type SerpResult } from "./types";

// Decision makers for a business: a Google search of LinkedIn profiles that name the company, parsed into people
// with their role, the owners and directors first.

export type Person = { name: string; first: string; last: string; title: string; url: string; score: number };

const ROLE = /\b(owner|founder|co-founder|director|managing|principal|partner|ceo|chief executive|president|broker|licensee|head of|general manager|proprietor)\b/i;

/** The name people use: Google listing names carry the city, the trade and keywords ("Northside Estate Agents Manchester"). */
export function brandOf(name: string, city: string): string {
	let n = name.split(/\s+[-–—|:]\s*|:\s+|\s*\|\s*/)[0];
	if (city) n = n.replace(new RegExp(`\\b${city.replace(/[^\w ]/g, "")}\\b`, "ig"), " ");
	n = n.replace(/\b(estate agents?|letting agents?|real estate agency|ltd\.?|limited|llc\.?|inc\.?|pty|realtor|top)\b/gi, " ").replace(/[,."]/g, " ").replace(/\s+/g, " ").trim();
	// "The Estate Agent" stripped down to "The" is no name at all.
	return n.replace(/^the\s*$/i, "").length >= 3 ? n : name.replace(new RegExp(`\\b${city.replace(/[^\w ]/g, "")}\\b|\\b(ltd\\.?|limited|llc\\.?|inc\\.?)`, "ig"), " ").replace(/\s+/g, " ").trim();
}

function query(recordId: number) {
	const r = getRecord(recordId);
	if (!r) return null;
	const city = String(r.data.city ?? "");
	const company = brandOf(String(r.data.company ?? r.name), city);
	const location = [city, r.data.country].filter(Boolean).join(", ");
	return { company, keyword: `site:linkedin.com/in "${company}" (director OR owner OR founder OR principal OR broker OR partner)`, location };
}

export function startPeople(recordId: number, force = false) {
	const q = query(recordId);
	if (!q) return null;
	enqueue("serp", { keyword: q.keyword, location: q.location, pages: 1 }, serpKey(q.keyword, q.location), force);
	return getPeople(recordId);
}

export function getPeople(recordId: number): { status: "queued" | "running" | "done" | "error" | "none"; error?: string; people: Person[] } {
	const q = query(recordId);
	if (!q) return { status: "none", people: [] };
	const key = serpKey(q.keyword, q.location);
	const snap = getSnap<SerpResult>(key)?.data;
	if (!snap) {
		const open = openJob(key);
		if (open) return { status: open.status as "queued" | "running", people: [] };
		const last = lastJob(key);
		return last ? { status: "error", error: last.error ?? "failed", people: [] } : { status: "none", people: [] };
	}
	const co = norm(q.company).replace(/\b(ltd|limited|llc|inc|pty|real estate|estate agents?|realty|properties|property|group)\b/g, "").trim();
	const people: Person[] = [];
	for (const o of snap.organic) {
		if (o.domain !== "linkedin.com" || (o.url && !/linkedin\.com\/in\//i.test(o.url))) continue;
		const parts = o.title.replace(/\s*\|\s*LinkedIn.*$/i, "").split(/\s+[-–|]\s+/);
		const name = (parts[0] ?? "").trim();
		if (!name || name.split(/\s+/).length > 4 || /linkedin/i.test(name)) continue;
		const title = parts.slice(1).join(" · ").trim();
		const words = name.split(/\s+/);
		let score = 0;
		if (ROLE.test(title)) score += 3;
		if (co && norm(title).includes(co.split(" ")[0])) score += 2;
		if (/\b(sales|assistant|intern|student|negotiator|lettings? (assistant|coordinator)|administrator)\b/i.test(title)) score -= 1;
		// No direct link when Google wouldn't hand it over: a LinkedIn people search finds the same person.
		const url = o.url ? o.url.split("?")[0] : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${name} ${q.company}`)}`;
		people.push({ name, first: words[0], last: words.slice(1).join(" "), title, url, score });
	}
	people.sort((a, b) => b.score - a.score);
	return { status: "done", people: people.slice(0, 8) };
}
