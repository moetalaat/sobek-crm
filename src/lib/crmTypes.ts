// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// CRM model shared by server, screens and MCP. Field-driven layouts: every module is a list of
// sections, every section a list of fields. Records store their values as JSON keyed by field key; lookup fields
// hold another record's id (all modules share one id space).

import { BRAND } from "@/brand";

export const MODULE_KEYS = ["leads", "contacts", "accounts", "deals", "tasks", "meetings", "calls", "offerings", "messages"] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export type FieldType = "text" | "email" | "phone" | "url" | "select" | "date" | "datetime" | "number" | "currency" | "textarea" | "lookup" | "tags";
export type Option = { v: string; c: string };
export type Field = {
	key: string;
	label: string;
	type: FieldType;
	options?: Option[];
	/** lookup: modules it can point at */
	to?: ModuleKey[];
	required?: boolean;
	/** spans both columns of a section */
	wide?: boolean;
};
/** offering: the pitch block (what we offer + attachments), shown in the main column, not with the details. */
export type Section = { title: string; fields: Field[]; offering?: boolean };
export type ModuleDef = {
	key: ModuleKey;
	name: string;
	single: string;
	icon: string;
	group: "Sales" | "Activities" | "Outreach";
	sections: Section[];
	/** fields that make up the record name */
	nameKeys: string[];
	columns: string[];
	/** select field the kanban groups by */
	kanban?: string;
	/** select field whose value marks a record closed (activities) */
	closed?: { key: string; values: string[] };
};

export type Values = Record<string, string | number | null>;
export type CrmRecord = { id: number; module: ModuleKey; name: string; data: Values; createdAt: number; updatedAt: number };
export type Note = { id: number; recordId: number; kind: "note" | "finding"; body: string; source: string | null; createdAt: number };
export type TimelineItem = { id: number; recordId: number; text: string; createdAt: number; actor: string | null; detail: string | null };
/** One entry of the global CRM activity feed. recordId is null once the record is gone. */
export type ActivityItem = { id: number; at: number; actor: string; recordId: number | null; module: ModuleKey; recordName: string; text: string; detail: string | null };
/** id -> display name + module, for lookup values */
export type Labels = Record<number, { name: string; module: ModuleKey }>;
/** An offering attachment: an uploaded file (served at /api/crm/files/<id>) or a link (a demo site, a report URL). */
export type CrmFile = { id: number; recordId: number; kind: "file" | "link"; name: string; url: string | null; mime: string | null; size: number | null; createdAt: number };
export type Offering = { recordId: number; module: ModuleKey; name: string; offer: string | null; details: string | null; files: CrmFile[] };
/** How far a message sent on WhatsApp from the CRM got. unconfirmed: WhatsApp did not answer in time, so it may or may
 *  not have gone. status is the least advanced of its parts (the text and each file). */
export type WaStatusLine = "unconfirmed" | "pending" | "sent" | "delivered" | "read" | "error";
export type WaLine = { to: string; status: WaStatusLine; at: number; updatedAt: number; parts: number; error: string | null; replied: boolean };
export type RecordDetail = {
	record: CrmRecord;
	files: CrmFile[];
	/** for a message: the offering on the lead/contact/account/deal it is about */
	offering: Offering | null;
	notes: Note[];
	timeline: TimelineItem[];
	related: CrmRecord[];
	labels: Labels;
	prev: number | null;
	next: number | null;
	/** for a message sent on WhatsApp from the CRM */
	whatsapp?: WaLine | null;
};

/** The status a lead can only reach once it has an offering. */
export const READY_STATUS = "Ready to pitch";
/** Suggested weak points to tag a lead with. Any other tag can be typed too. */
export const LEAD_TAGS = ["Content", "Enquiry form", "Google profile", "Local SEO", "Online booking", "On-page SEO", "Reviews", "Search visibility", "Site redesign", "Slow site"];
/** Tags are stored comma-separated in one field value. */
export const splitTags = (v: unknown): string[] => {
	const seen = new Set<string>();
	return String(v ?? "")
		.split(",")
		.map((t) => t.trim())
		.filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
		.map((t) => LEAD_TAGS.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t.slice(0, 40));
};
export const joinTags = (tags: string[]): string => tags.join(", ");
export type Channel = { key: string; label: string; href: string; activity: string | null; best: boolean; quiet: boolean };
/** Where a lead can be reached. Best channel first; a channel whose checked activity shows nobody home counts as quiet. */
export function leadChannels(d: Values): Channel[] {
	const best = String(d.bestChannel ?? "");
	const rows: [string, string, string | null, string | null, string][] = [
		["email", "Email", d.email ? `mailto:${d.email}` : null, null, "Email"],
		["linkedin", "LinkedIn", d.linkedin ? String(d.linkedin) : null, d.linkedinActivity ? String(d.linkedinActivity) : null, "LinkedIn"],
		["phone", "Phone", d.phone ? `tel:${String(d.phone).replace(/[^\d+]/g, "")}` : null, null, "Phone"],
		["instagram", "Instagram", d.instagram ? String(d.instagram) : null, d.instagramActivity ? String(d.instagramActivity) : null, "Instagram DM"],
		["facebook", "Facebook", d.facebook ? String(d.facebook) : null, d.facebookActivity ? String(d.facebookActivity) : null, "Facebook"],
		["tiktok", "TikTok", d.tiktok ? String(d.tiktok) : null, d.tiktokActivity ? String(d.tiktokActivity) : null, "TikTok"],
		["x", "X", d.x ? String(d.x) : null, null, "X"],
		["youtube", "YouTube", d.youtube ? String(d.youtube) : null, null, "YouTube"],
	];
	return rows
		.filter(([, , href]) => href)
		.map(([key, label, href, activity, bestName]) => ({ key, label, href: href!, activity, best: best === bestName, quiet: !!activity && ["None", "Barely", "Not found"].includes(activity) }))
		.sort((a, b) => Number(b.best) - Number(a.best));
}

// Dot colours: the categorical palette in globals.css (--s1..--s8), plus good/bad.
const o = (v: string, c: string): Option => ({ v, c });
const GREY = "var(--s8)";

const SOURCES = [o("LinkedIn", "var(--s1)"), o("Instagram", "var(--s5)"), o("Google Maps", "var(--s3)"), o("Google Search", "var(--s4)"), o("Website", "var(--s7)"), o("Referral", "var(--s2)"), o("Event", "var(--s6)"), o("Other", GREY)];
const t = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, type: "text", ...extra });
const url = (key: string, label: string): Field => ({ key, label, type: "url" });
const ACTIVITY: Option[] = [o("Active", "var(--good)"), o("Occasional", "var(--s4)"), o("Barely", "var(--s2)"), o("None", "var(--bad)"), o("Not found", GREY)];
const social = (key: string, label: string): Field => ({ key, label, type: "select", options: ACTIVITY });
/** How active the person or business really is on each platform, checked when tracing a lead. */
const socialActivity: Section = {
	title: "Social Activity",
	fields: [
		social("linkedinActivity", "LinkedIn Activity"),
		social("instagramActivity", "Instagram Activity"),
		social("facebookActivity", "Facebook Activity"),
		social("tiktokActivity", "TikTok Activity"),
		{ key: "bestChannel", label: "Best Channel", type: "select", options: [o("Email", "var(--s1)"), o("LinkedIn", "var(--s7)"), o("Instagram DM", "var(--s5)"), o("Facebook", "var(--s2)"), o("WhatsApp", "var(--s3)"), o("Phone", "var(--s4)")] },
		{ key: "socialChecked", label: "Checked On", type: "date" },
		t("socialNotes", "Social Notes", { wide: true }),
	],
};
const desc: Section = { title: "Description", fields: [{ key: "description", label: "Description", type: "textarea", wide: true }] };
const address: Section = { title: "Address", fields: [t("city", "City"), t("country", "Country")] };
const offering: Section = {
	title: "Offering",
	offering: true,
	fields: [t("offer", "Offer", { wide: true }), { key: "offerDetails", label: "Details", type: "textarea", wide: true }],
};
const related = (to: ModuleKey[] = ["leads", "contacts", "accounts", "deals"]): Field => ({ key: "related", label: "Related to", type: "lookup", to });

export const MODULES: Record<ModuleKey, ModuleDef> = {
	leads: {
		key: "leads",
		name: "Leads",
		single: "Lead",
		icon: "person_add",
		group: "Sales",
		nameKeys: ["firstName", "lastName"],
		columns: ["name", "company", "status", "tags", "industry", "linkedinActivity", "googleRating", "googleReviews", "city", "createdAt"],
		kanban: "status",
		sections: [
			{
				title: "Lead Information",
				fields: [
					t("firstName", "First Name"),
					t("lastName", "Last Name"),
					t("title", "Title"),
					t("company", "Company"),
					t("industry", "Niche"),
					{ key: "email", label: "Email", type: "email" },
					{ key: "phone", label: "Phone", type: "phone" },
					url("website", "Website"),
					{ key: "source", label: "Lead Source", type: "select", options: SOURCES },
					{
						key: "status",
						label: "Lead Status",
						type: "select",
						options: [o("New", GREY), o("Pending offering", "var(--s1)"), o("Ready to pitch", "var(--s7)"), o("Contacted", "var(--s4)"), o("Replied", "var(--s3)"), o("Qualified", "var(--s6)"), o("Not a fit", "var(--bad)"), o("Lost", "var(--s2)")],
					},
					{ key: "rating", label: "Rating", type: "select", options: [o("Hot", "var(--bad)"), o("Warm", "var(--s4)"), o("Cold", "var(--s1)")] },
					{ key: "tags", label: "Tags", type: "tags", wide: true },
				],
			},
			{
				title: "Online Presence",
				fields: [
					url("google", "Google Maps"),
					{ key: "googleRating", label: "Google Rating", type: "number" },
					{ key: "googleReviews", label: "Google Reviews", type: "number" },
					url("linkedin", "LinkedIn"),
					url("instagram", "Instagram"),
					url("facebook", "Facebook"),
					url("tiktok", "TikTok"),
					url("x", "X"),
					url("youtube", "YouTube"),
				],
			},
			socialActivity,
			address,
			desc,
			offering,
		],
	},
	contacts: {
		key: "contacts",
		name: "Contacts",
		single: "Contact",
		icon: "contacts",
		group: "Sales",
		nameKeys: ["firstName", "lastName"],
		columns: ["name", "account", "title", "email", "phone", "source", "createdAt"],
		sections: [
			{
				title: "Contact Information",
				fields: [
					t("firstName", "First Name"),
					t("lastName", "Last Name", { required: true }),
					t("title", "Title"),
					t("industry", "Niche"),
					{ key: "account", label: "Account", type: "lookup", to: ["accounts"] },
					{ key: "email", label: "Email", type: "email" },
					{ key: "phone", label: "Phone", type: "phone" },
					{ key: "source", label: "Lead Source", type: "select", options: SOURCES },
				],
			},
			{ title: "Online Presence", fields: [url("linkedin", "LinkedIn"), url("instagram", "Instagram"), url("facebook", "Facebook"), url("x", "X")] },
			socialActivity,
			address,
			desc,
			offering,
		],
	},
	accounts: {
		key: "accounts",
		name: "Accounts",
		single: "Account",
		icon: "apartment",
		group: "Sales",
		nameKeys: ["name"],
		columns: ["name", "industry", "type", "website", "city", "country", "createdAt"],
		kanban: "type",
		sections: [
			{
				title: "Account Information",
				fields: [
					t("name", "Account Name", { required: true }),
					url("website", "Website"),
					t("industry", "Niche"),
					{ key: "type", label: "Type", type: "select", options: [o("Prospect", "var(--s1)"), o("Customer", "var(--s3)"), o("Partner", "var(--s7)"), o("Competitor", "var(--s2)"), o("Other", GREY)] },
					{ key: "employees", label: "Employees", type: "number" },
					{ key: "phone", label: "Phone", type: "phone" },
				],
			},
			{ title: "Online Presence", fields: [url("google", "Google Maps"), url("linkedin", "LinkedIn"), url("instagram", "Instagram"), url("facebook", "Facebook"), url("tiktok", "TikTok"), url("youtube", "YouTube")] },
			socialActivity,
			address,
			desc,
			offering,
		],
	},
	deals: {
		key: "deals",
		name: "Deals",
		single: "Deal",
		icon: "handshake",
		group: "Sales",
		nameKeys: ["name"],
		columns: ["name", "account", "stage", "amount", "closingDate", "contact", "createdAt"],
		kanban: "stage",
		sections: [
			{
				title: "Deal Information",
				fields: [
					t("name", "Deal Name", { required: true }),
					t("industry", "Niche"),
					{ key: "account", label: "Account", type: "lookup", to: ["accounts"] },
					{ key: "contact", label: "Contact", type: "lookup", to: ["contacts"] },
					{ key: "amount", label: "Amount", type: "currency" },
					{
						key: "stage",
						label: "Stage",
						type: "select",
						options: [o("Qualification", GREY), o("Needs analysis", "var(--s1)"), o("Proposal sent", "var(--s7)"), o("Negotiation", "var(--s4)"), o("Closed won", "var(--good)"), o("Closed lost", "var(--bad)")],
					},
					{ key: "closingDate", label: "Closing Date", type: "date" },
					t("nextStep", "Next Step"),
					{ key: "source", label: "Lead Source", type: "select", options: SOURCES },
				],
			},
			desc,
			offering,
		],
	},
	tasks: {
		key: "tasks",
		name: "Tasks",
		single: "Task",
		icon: "check_box",
		group: "Activities",
		nameKeys: ["subject"],
		columns: ["name", "due", "status", "priority", "related", "createdAt"],
		kanban: "status",
		closed: { key: "status", values: ["Completed", "Deferred"] },
		sections: [
			{
				title: "Task Information",
				fields: [
					t("subject", "Subject", { required: true }),
					{ key: "due", label: "Due Date", type: "date" },
					{ key: "status", label: "Status", type: "select", options: [o("Not started", GREY), o("In progress", "var(--s1)"), o("Waiting", "var(--s4)"), o("Completed", "var(--good)"), o("Deferred", "var(--s8)")] },
					{ key: "priority", label: "Priority", type: "select", options: [o("High", "var(--bad)"), o("Normal", "var(--s4)"), o("Low", "var(--s8)")] },
					related(),
				],
			},
			desc,
		],
	},
	meetings: {
		key: "meetings",
		name: "Meetings",
		single: "Meeting",
		icon: "calendar_month",
		group: "Activities",
		nameKeys: ["title"],
		columns: ["name", "from", "to", "location", "related", "createdAt"],
		sections: [
			{
				title: "Meeting Information",
				fields: [t("title", "Title", { required: true }), { key: "from", label: "From", type: "datetime" }, { key: "to", label: "To", type: "datetime" }, t("location", "Location or link"), related()],
			},
			desc,
		],
	},
	calls: {
		key: "calls",
		name: "Calls",
		single: "Call",
		icon: "call",
		group: "Activities",
		nameKeys: ["subject"],
		columns: ["name", "start", "callType", "status", "related", "createdAt"],
		kanban: "status",
		closed: { key: "status", values: ["Completed", "Missed"] },
		sections: [
			{
				title: "Call Information",
				fields: [
					t("subject", "Subject", { required: true }),
					{ key: "callType", label: "Call Type", type: "select", options: [o("Outbound", "var(--s1)"), o("Inbound", "var(--s3)")] },
					{ key: "status", label: "Call Status", type: "select", options: [o("Scheduled", "var(--s4)"), o("Completed", "var(--good)"), o("Missed", "var(--bad)")] },
					{ key: "start", label: "Start Time", type: "datetime" },
					{ key: "duration", label: "Duration (min)", type: "number" },
					related(),
					t("result", "Call Result", { wide: true }),
				],
			},
			desc,
		],
	},
	offerings: {
		key: "offerings",
		name: "Offerings",
		single: "Offering",
		icon: "stacks",
		group: "Outreach",
		nameKeys: ["title"],
		columns: ["name", "type", "status", "related", "industry", "link", "sentOn", "createdAt"],
		kanban: "status",
		sections: [
			{
				title: "Offering",
				fields: [
					t("title", "Title", { required: true }),
					{ key: "type", label: "Type", type: "select", options: [o("Website", "var(--s1)"), o("Homepage", "var(--s7)"), o("Report", "var(--s3)"), o("SEO audit", "var(--s4)"), o("Chatbot", "var(--s5)"), o("Other", GREY)] },
					{ key: "status", label: "Status", type: "select", options: [o("Draft", GREY), o("Ready", "var(--s7)"), o("Sent", "var(--s1)"), o("No answer", "var(--s4)"), o("Replied", "var(--s3)"), o("Approved", "var(--good)"), o("Rejected", "var(--bad)"), o("Shelved", "var(--s8)")] },
					related(),
					t("industry", "Niche"),
					url("link", "Link"),
					{ key: "channel", label: "Sent Via", type: "select", options: [o("Email", "var(--s1)"), o("LinkedIn", "var(--s7)"), o("Instagram DM", "var(--s5)"), o("Facebook", "var(--s2)"), o("WhatsApp", "var(--s3)"), o("Phone", "var(--s4)")] },
					{ key: "sentOn", label: "Sent On", type: "date" },
					{ key: "answeredOn", label: "Answered On", type: "date" },
				],
			},
			desc,
		],
	},
	messages: {
		key: "messages",
		name: "Messages",
		single: "Message",
		icon: "send",
		group: "Outreach",
		nameKeys: ["subject"],
		columns: ["name", "related", "channel", "status", "sentOn", "createdAt"],
		kanban: "status",
		sections: [
			{
				title: "Message",
				fields: [
					t("subject", "Subject", { required: true }),
					related(["leads", "contacts", "accounts", "deals"]),
					{ key: "channel", label: "Channel", type: "select", options: [o("Email", "var(--s1)"), o("LinkedIn", "var(--s7)"), o("Instagram DM", "var(--s5)"), o("Facebook", "var(--s2)"), o("X", GREY), o("WhatsApp", "var(--s3)"), o("Phone", "var(--s4)")] },
					{ key: "status", label: "Status", type: "select", options: [o("Draft", GREY), o("Ready", "var(--s7)"), o("Sent", "var(--s1)"), o("Replied", "var(--good)"), o("No reply", "var(--s4)")] },
					t("to", "To"),
					{ key: "sentOn", label: "Sent On", type: "date" },
				],
			},
			{ title: "Body", fields: [{ key: "body", label: "Body", type: "textarea", wide: true }] },
		],
	},
};

export const isModule = (m: unknown): m is ModuleKey => typeof m === "string" && (MODULE_KEYS as readonly string[]).includes(m);
export const OFFER_MODULES: ModuleKey[] = ["leads", "contacts", "accounts", "deals"];
export const fieldsOf = (m: ModuleKey): Field[] => MODULES[m].sections.flatMap((s) => s.fields);
export const fieldOf = (m: ModuleKey, key: string): Field | undefined => fieldsOf(m).find((f) => f.key === key);
export const ACTIVITY_MODULES: ModuleKey[] = ["tasks", "meetings", "calls"];

/** Pseudo-columns every list can show. */
export const META_COLUMNS: Record<string, string> = { name: "Name", createdAt: "Created", updatedAt: "Modified" };
export const columnLabel = (m: ModuleKey, key: string) => {
	if (key === "name") return `${MODULES[m].single} Name`;
	return META_COLUMNS[key] ?? fieldOf(m, key)?.label ?? key;
};

export function recordName(m: ModuleKey, d: Values): string {
	const n = MODULES[m].nameKeys.map((k) => d[k]).filter((v) => v !== null && v !== undefined && v !== "").join(" ").trim() || (m === "leads" && d.company ? String(d.company) : "");
	return n || `Untitled ${MODULES[m].single.toLowerCase()}`;
}

export function isClosed(r: CrmRecord): boolean {
	const c = MODULES[r.module].closed;
	if (c) return c.values.includes(String(r.data[c.key] ?? ""));
	if (r.module === "meetings") {
		const end = String(r.data.to ?? r.data.from ?? "");
		return !!end && new Date(end).getTime() < Date.now();
	}
	return false;
}

export const optionColor = (f: Field | undefined, v: unknown) => f?.options?.find((x) => x.v === v)?.c ?? null;

export function fmtMoney(n: unknown): string {
	const x = typeof n === "number" ? n : Number(n);
	if (n === null || n === undefined || n === "" || !Number.isFinite(x)) return "";
	return x.toLocaleString("en-US", { style: "currency", currency: BRAND.currency, maximumFractionDigits: x % 1 ? 2 : 0 });
}

export function fmtDate(v: unknown, withTime = false): string {
	if (!v) return "";
	const s = String(v);
	const d = typeof v === "number" ? new Date(v) : new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T00:00:00" : s);
	if (Number.isNaN(d.getTime())) return s;
	const now = new Date();
	const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
	return withTime ? `${date}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : date;
}

export function initials(name: string): string {
	const p = name.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).filter(Boolean);
	return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ""))).toUpperCase() || "?";
}

/** Text for a field value as a list cell or a read-only value shows it. */
export function display(f: Field | undefined, v: unknown, labels: Labels = {}): string {
	if (v === null || v === undefined || v === "") return "";
	if (!f) return String(v);
	switch (f.type) {
		case "currency":
			return fmtMoney(v);
		case "number":
			return Number(v).toLocaleString("en-US");
		case "date":
			return fmtDate(v);
		case "datetime":
			return fmtDate(v, true);
		case "lookup":
			return labels[Number(v)]?.name ?? `#${v}`;
		case "url":
			return String(v).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
		default:
			return String(v);
	}
}

/** The line under a record's name: "Title at Company", the account of a deal, what an activity is about. */
export function subtitle(r: CrmRecord, labels: Labels): string {
	const d = r.data;
	const look = (k: string) => (typeof d[k] === "number" ? (labels[d[k] as number]?.name ?? "") : "");
	switch (r.module) {
		case "leads":
			return [d.title, d.company && d.company !== r.name ? d.company : null].filter(Boolean).join(" at ") || [d.industry, d.city].filter(Boolean).join(" · ");
		case "contacts":
			return [d.title, look("account")].filter(Boolean).join(" at ");
		case "accounts":
			return [d.industry, [d.city, d.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
		case "deals":
			return [look("account"), fmtMoney(d.amount)].filter(Boolean).join(" · ");
		case "messages":
			return [look("related"), d.channel].filter(Boolean).join(" · ");
		case "offerings":
			return [d.type, look("related")].filter(Boolean).join(" · ");
		default:
			return look("related");
	}
}
