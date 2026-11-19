// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { createRecord, listRecords } from "../crm";
import { addNote } from "../crm";
import { enqueue, getSnap, lastJob, mapsSearchKeys, openJob } from "./store";
import { canonicalNiche, domainOf, mapsKey, norm, type MapsResult, type Search } from "./types";

// Prospect searches: a Google Maps search for a niche in a place, listed on the Find screen, from which businesses
// become CRM leads.

export function startSearch(query: string, location: string, limit = 20, force = false) {
	const key = mapsKey(query, location);
	enqueue("maps", { query: query.trim(), location: location.trim(), limit: Math.min(Math.max(limit, 5), 60) }, key, force);
	return getSearch(key);
}

export function getSearch(key: string): Search | null {
	const snap = getSnap<MapsResult>(key);
	const open = openJob(key);
	const last = lastJob(key);
	const [q, loc] = key.replace(/^maps:/, "").split("|");
	if (!snap && !last) return null;
	return {
		key,
		query: snap?.data.query ?? String(last?.input.query ?? q),
		location: snap?.data.location ?? String(last?.input.location ?? loc),
		at: snap?.at ?? null,
		status: open ? open.status : snap ? "cached" : (last?.status ?? "error"),
		error: !snap && last?.status === "error" ? last.error : null,
		places: snap?.data.places ?? [],
	};
}

export function listSearches(): Search[] {
	return mapsSearchKeys(40)
		.map(getSearch)
		.filter((s): s is Search => !!s);
}

/** Which places of a search are already in the CRM (by website domain or exact name), as record ids. */
export function inCrm(s: Search): Record<number, { id: number; module: string }> {
	const recs = listRecords().filter((r) => r.module === "leads" || r.module === "accounts" || r.module === "contacts");
	const out: Record<number, { id: number; module: string }> = {};
	s.places.forEach((p, i) => {
		const d = domainOf(p.website);
		const hit = recs.find((r) => (d && domainOf(String(r.data.website ?? "")) === d) || norm(String(r.data.company ?? r.data.name ?? "")) === norm(p.name));
		if (hit) out[i] = { id: hit.id, module: hit.module };
	});
	return out;
}

/** Adds the chosen places to the CRM as leads (skipping ones already there). Returns the new lead ids. */
export function importPlaces(key: string, indexes: number[], niche?: string): number[] {
	const s = getSearch(key);
	if (!s) return [];
	const have = inCrm(s);
	const [city, ...rest] = s.location.split(",").map((x) => x.trim());
	const country = rest.join(", ") || null;
	const ids: number[] = [];
	for (const i of indexes) {
		const p = s.places[i];
		if (!p || have[i]) continue;
		const r = createRecord("leads", {
			company: p.name,
			industry: canonicalNiche(niche ?? s.query),
			website: p.website,
			phone: p.phone,
			google: p.mapsUrl,
			googleRating: p.rating,
			googleReviews: p.reviews,
			source: "Google Maps",
			status: "New",
			city: city || null,
			country,
			description: [p.category, p.address].filter(Boolean).join(" · ") || null,
		});
		if (r.record) {
			ids.push(r.record.id);
			if (p.rank) addNote(r.record.id, "note", `Found on Google Maps: #${p.rank} for "${s.query}" in ${s.location}${p.rating ? `, ${p.rating} stars from ${p.reviews ?? 0} reviews` : ""}.`);
		}
	}
	return ids;
}
