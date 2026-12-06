// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { getCountries, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

// Phone numbers for WhatsApp. Leads keep their number the way Google Maps shows it ("(512) 436-0832", "+966 ...") and
// their country as free text from the search ("TX, USA", "Saudi Arabia"); WhatsApp needs the international number.
// Pure (no app imports), so node --test can run it directly.

/** Lowercase, no accents, Arabic letters folded (alef forms, taa marbuta, alef maqsura), no dots, single spaces. */
function norm(s: string): string {
	return s
		.normalize("NFKD")
		.replace(/[̀-ًͯ-ٰٟ]/g, "")
		.replace(/[أإآ]/g, "ا")
		.replace(/ة/g, "ه")
		.replace(/ى/g, "ي")
		.toLowerCase()
		.replace(/[.'’]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

const ALIASES: Record<string, CountryCode> = {
	usa: "US",
	us: "US",
	"united states of america": "US",
	america: "US",
	uk: "GB",
	britain: "GB",
	"great britain": "GB",
	england: "GB",
	scotland: "GB",
	wales: "GB",
	"northern ireland": "GB",
	ksa: "SA",
	saudi: "SA",
	"kingdom of saudi arabia": "SA",
	uae: "AE",
	emirates: "AE",
	turkey: "TR",
	holland: "NL",
	"czech republic": "CZ",
	"ivory coast": "CI",
	russia: "RU",
	korea: "KR",
	"south korea": "KR",
	[norm("السعودية")]: "SA",
	[norm("المملكة")]: "SA",
	[norm("الإمارات")]: "AE",
	[norm("أمريكا")]: "US",
	[norm("امريكا")]: "US",
	[norm("الولايات المتحدة")]: "US",
	[norm("بريطانيا")]: "GB",
	[norm("المملكة المتحدة")]: "GB",
	[norm("الأردن")]: "JO",
	[norm("تركيا")]: "TR",
};

// "Austin, TX": a two-letter US state code on its own means the US ("CA" is California here, not Canada).
const US_STATES = new Set(
	"AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR".split(" "),
);

let names: Map<string, CountryCode> | null = null;
/** Every country's English and Arabic name, from the runtime's own data. */
function countryNames(): Map<string, CountryCode> {
	if (names) return names;
	const m = new Map<string, CountryCode>();
	for (const lang of ["en", "ar"]) {
		let dn: Intl.DisplayNames | null = null;
		try {
			dn = new Intl.DisplayNames([lang], { type: "region" });
		} catch {
			continue;
		}
		for (const c of getCountries()) {
			const n = dn.of(c);
			if (n && n !== c) m.set(norm(n), c);
		}
	}
	for (const [k, v] of Object.entries(ALIASES)) m.set(k, v);
	names = m;
	return m;
}

/** The ISO country code a free-text location ends in ("Austin, TX, USA" -> US), or null. */
export function countryCode(text: string | null | undefined): CountryCode | null {
	const s = String(text ?? "").trim();
	if (!s) return null;
	const known = countryNames();
	const parts = s.split(/[,،]| - /).map((p) => p.trim()).filter(Boolean);
	for (const part of [...parts].reverse()) {
		const hit = known.get(norm(part));
		if (hit) return hit;
		if (/^[a-z]{2}$/i.test(part) && US_STATES.has(part.toUpperCase())) return "US";
	}
	return known.get(norm(s)) ?? null;
}

export type WaNumber = { e164: string; digits: string; display: string; country: string | null };

const asciiDigits = (s: string) =>
	s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** A phone number as WhatsApp wants it: digits with the country code. The lead's country fills in a local number. */
export function toWhatsApp(raw: unknown, countryText?: string | null): WaNumber | { error: string } {
	let s = asciiDigits(String(raw ?? "").trim()).replace(/^tel:/i, "").trim();
	if (!/\d/.test(s)) return { error: "No phone number" };
	const compact = s.replace(/[\s().-]/g, "");
	if (/^00\d/.test(compact)) s = `+${compact.slice(2)}`;
	const plus = s.startsWith("+");
	const cc = plus ? null : countryCode(countryText);
	if (!plus && !cc) return { error: "Write the number with + and the country code (the lead's country is not known)" };
	const p = parsePhoneNumberFromString(s, cc ?? undefined);
	if (!p || !p.isValid()) return { error: `${String(raw).trim()} is not a valid ${cc ? `${cc} ` : ""}phone number` };
	return { e164: p.number, digits: p.number.slice(1), display: p.formatInternational(), country: p.country ?? null };
}
