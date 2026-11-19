// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Search phrases per niche: what customers actually type, by intent. {a} is the area (suburb or city).
// A niche without a pack gets the generic set.

const PACKS: Record<string, string[]> = {
	dentist: [
		"dentist {a}",
		"dentist near me",
		"best dentist {a}",
		"nhs dentist {a}",
		"private dentist {a}",
		"emergency dentist {a}",
		"dental implants {a}",
		"invisalign {a}",
		"teeth whitening {a}",
		"cosmetic dentist {a}",
		"childrens dentist {a}",
		"dental hygienist {a}",
	],
	"real estate agency": ["real estate agent {a}", "estate agents {a}", "real estate agent near me", "best real estate agent {a}", "sell my house {a}", "property valuation {a}", "houses for sale {a}", "rental property management {a}", "letting agents {a}", "real estate agency {a}"],
	gym: ["gym {a}", "gym near me", "best gym {a}", "24 hour gym {a}", "personal trainer {a}", "gym membership {a}", "crossfit {a}", "womens gym {a}", "strength training {a}", "fitness classes {a}"],
};
PACKS["real estate"] = PACKS["real estate agency"];
PACKS["estate agents"] = PACKS["real estate agency"];
const GENERIC = ["{n} {a}", "{n} near me", "best {n} {a}", "{n} {a} prices", "cheap {n} {a}", "top rated {n} {a}", "{n} open now {a}", "local {n} {a}"];

export function keywordPack(niche: string, area: string): string[] {
	const n = niche.trim().toLowerCase();
	const a = area.trim().toLowerCase();
	const pack = PACKS[n] ?? PACKS[n.replace(/s$/, "")] ?? GENERIC;
	return [...new Set(pack.map((k) => k.replace("{a}", a).replace("{n}", n).replace(/\s+/g, " ").trim()))];
}

/** Listing and review platforms that show up for a business's own name, by domain. */
export const PLATFORMS: { key: string; name: string; domains: string[]; niches?: string[] }[] = [
	{ key: "google", name: "Google Business Profile", domains: [] },
	{ key: "nhs", name: "NHS website", domains: ["nhs.uk"], niches: ["dentist"] },
	{ key: "facebook", name: "Facebook", domains: ["facebook.com"] },
	{ key: "instagram", name: "Instagram", domains: ["instagram.com"] },
	{ key: "doctify", name: "Doctify", domains: ["doctify.com"], niches: ["dentist"] },
	{ key: "trustpilot", name: "Trustpilot", domains: ["trustpilot.com"] },
	{ key: "yell", name: "Yell", domains: ["yell.com"] },
	{ key: "whatclinic", name: "WhatClinic", domains: ["whatclinic.com"], niches: ["dentist"] },
	{ key: "healthengine", name: "HealthEngine", domains: ["healthengine.com.au"], niches: ["dentist"] },
	{ key: "ratemds", name: "RateMDs", domains: ["ratemds.com"], niches: ["dentist"] },
	{ key: "yelp", name: "Yelp", domains: ["yelp.com", "yelp.co.uk", "yelp.ca", "yelp.com.au"] },
	{ key: "linkedin", name: "LinkedIn", domains: ["linkedin.com"] },
	{ key: "tiktok", name: "TikTok", domains: ["tiktok.com"] },
	{ key: "youtube", name: "YouTube", domains: ["youtube.com"] },
];
export const platformsFor = (niche: string) => PLATFORMS.filter((p) => !p.niches || p.niches.includes(niche.trim().toLowerCase()));
