// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Fills CRM leads with their decision maker from Outscraper's Emails & Contacts: name, title, email, LinkedIn.
// All the people found go into a note on the lead. Leads without a LinkedIn profile are listed at the end.
//   node intel/contacts.mjs 29 30 31        (CRM lead ids)
import { env, need, tool } from "./env.mjs";

need("OUTSCRAPER_API_KEY", "API_TOKEN");
const domainOf = (u) => {
	try {
		return new URL(/^https?:/.test(u) ? u : `https://${u}`).hostname.replace(/^www\d*\./, "");
	} catch {
		return null;
	}
};
const titleCase = (s) => s.replace(/\S+/g, (w) => w[0].toUpperCase() + w.slice(1));

/** Higher is more likely to be who decides: owners and directors over managers over agents. */
function score(e) {
	const t = (e.title || "").toLowerCase();
	let s = 0;
	if ((e.categories || []).includes("decision makers")) s += 4;
	if (/\b(owner|founder|co-?founder|principal|ceo|president|proprietor|licensee|managing director|broker)\b/.test(t)) s += 5;
	else if (/\b(director|partner|managing|head of|general manager)\b/.test(t)) s += 3;
	else if (/\bmanager\b/.test(t)) s += 1;
	if (["owner", "c_suite", "vp", "director", "partner"].includes(e.level)) s += 2;
	if (e.socials?.linkedin) s += 2;
	if (/\b(negotiator|assistant|associate|agent|administrator|coordinator|intern)\b/.test(t)) s -= 2;
	return s;
}

const ids = process.argv.slice(2).map(Number);
const leads = [];
for (const id of ids) {
	const r = await tool("crm_get", { id });
	if (r?.fields?.website) leads.push({ id, name: r.name, domain: domainOf(r.fields.website) });
}
const found = new Map();
for (let i = 0; i < leads.length; i += 6) {
	const batch = leads.slice(i, i + 6);
	const q = new URLSearchParams({ async: "false" });
	for (const l of batch) q.append("query", l.domain);
	let res = null;
	for (let a = 0; a < 4 && !res; a++) {
		try {
			res = await fetch(`https://api.app.outscraper.com/emails-and-contacts?${q}`, { headers: { "X-API-KEY": env.OUTSCRAPER_API_KEY }, signal: AbortSignal.timeout(280000) });
		} catch (e) {
			console.log(`retry ${a + 1}: ${e.cause?.code ?? e.message}`);
			await new Promise((r) => setTimeout(r, 15000));
		}
	}
	if (!res) continue;
	if (!res.ok) {
		console.log("Outscraper", res.status, (await res.text()).slice(0, 200));
		continue;
	}
	for (const row of (await res.json()).data ?? []) {
		const x = Array.isArray(row) ? row[0] : row;
		if (x?.query) found.set(x.query, x);
	}
	console.log(`looked up ${Math.min(i + 6, leads.length)} of ${leads.length}`);
}

const noLinkedin = [];
for (const l of leads) {
	const x = found.get(l.domain);
	if (!x) {
		console.log(l.id, l.name, "- nothing returned");
		noLinkedin.push(l.id);
		continue;
	}
	const people = (x.emails ?? []).filter((e) => e.full_name);
	const onDomain = (e) => e.value?.toLowerCase().endsWith(`@${l.domain}`);
	people.sort((a, b) => score(b) - score(a));
	const best = people[0] && score(people[0]) >= 1 ? people[0] : null;
	const generic = (x.emails ?? []).find((e) => onDomain(e) && /^(info|hello|enquir|contact|sales|office|admin)/i.test(e.value))?.value ?? (x.emails ?? []).find(onDomain)?.value ?? null;
	const fields = {};
	if (best) {
		const [first, ...rest] = titleCase(best.full_name.trim()).split(/\s+/);
		fields.firstName = first;
		fields.lastName = rest.join(" ") || null;
		if (best.title) fields.title = titleCase(best.title);
		if (best.socials?.linkedin) fields.linkedin = `https://www.linkedin.com/in/${best.socials.linkedin}`;
	}
	const email = best && onDomain(best) ? best.value : generic;
	if (email) fields.email = email;
	const s = x.socials ?? {};
	if (s.facebook) fields.facebook = String(s.facebook).startsWith("http") ? s.facebook : `https://www.facebook.com/${s.facebook}`;
	if (s.instagram) fields.instagram = String(s.instagram).startsWith("http") ? s.instagram : `https://www.instagram.com/${s.instagram}`;
	const lines = people.slice(0, 12).map((e) => `${titleCase(e.full_name)}${e.title ? `, ${e.title}` : ""}${e.value ? ` <${e.value}>` : ""}${e.socials?.linkedin ? ` linkedin.com/in/${e.socials.linkedin}` : ""}`);
	const facts = [x.details?.size ? `Staff ${x.details.size.f}-${x.details.size.t}` : null, x.details?.founded ? `founded ${x.details.founded}` : null, x.details?.type].filter(Boolean).join(", ");
	const note = [`People found at ${l.domain} (Outscraper):`, ...lines, facts ? `Company: ${facts}` : null].filter(Boolean).join("\n");
	await tool("crm_save", { id: l.id, fields, ...(lines.length || facts ? { notes: [note] } : {}) });
	if (!fields.linkedin) noLinkedin.push(l.id);
	console.log(l.id, l.name.slice(0, 36), "|", best ? `${best.full_name} (${best.title ?? "?"})` : "no person", "|", fields.linkedin ? "LinkedIn" : "no LinkedIn", "|", email ?? "no email");
}
console.log("NO_LINKEDIN", noLinkedin.join(" "));
