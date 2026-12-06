// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// node --test src/lib/phone.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { countryCode, toWhatsApp } from "./phone.ts";

test("the country comes from the free text a search leaves on a lead", () => {
	const cases = {
		"TX, USA": "US",
		"Austin, TX, USA": "US",
		"United States": "US",
		"U.S.A.": "US",
		"Saudi Arabia": "SA",
		"Riyadh, Saudi Arabia": "SA",
		KSA: "SA",
		Egypt: "EG",
		"Cairo, Egypt": "EG",
		"مصر": "EG",
		"القاهرة، مصر": "EG",
		"السعودية": "SA",
		UAE: "AE",
		"Dubai, United Arab Emirates": "AE",
		"الإمارات": "AE",
		UK: "GB",
		England: "GB",
		Turkey: "TR",
		"Toronto, ON, Canada": "CA",
		// A US state code alone is the US: "CA" here is California, not Canada.
		"Austin, TX": "US",
		"Los Angeles, CA": "US",
	};
	for (const [text, code] of Object.entries(cases)) assert.equal(countryCode(text), code, text);
	for (const text of ["", "   ", "Narnia", null, undefined]) assert.equal(countryCode(text), null, String(text));
});

const pick = (r) => ("error" in r ? r : { e164: r.e164, digits: r.digits });

test("numbers as Google Maps shows them become international numbers", () => {
	assert.deepEqual(pick(toWhatsApp("(512) 436-0832", "TX, USA")), { e164: "+15124360832", digits: "15124360832" });
	// The list card sometimes loses the opening bracket.
	assert.deepEqual(pick(toWhatsApp("512) 436-0832", "TX, USA")), { e164: "+15124360832", digits: "15124360832" });
	assert.deepEqual(pick(toWhatsApp("+966 11 234 5678", null)), { e164: "+966112345678", digits: "966112345678" });
	assert.deepEqual(pick(toWhatsApp("010 1234 5678", "Egypt")), { e164: "+201012345678", digits: "201012345678" });
	assert.deepEqual(pick(toWhatsApp("02 2345 6789", "Cairo, Egypt")), { e164: "+20223456789", digits: "20223456789" });
	assert.deepEqual(pick(toWhatsApp("00966 50 123 4567", "")), { e164: "+966501234567", digits: "966501234567" });
	assert.deepEqual(pick(toWhatsApp("٠١٠١٢٣٤٥٦٧٨", "مصر")), { e164: "+201012345678", digits: "201012345678" });
	assert.deepEqual(pick(toWhatsApp("tel:+201012345678", "")), { e164: "+201012345678", digits: "201012345678" });
});

test("a number that can't be read says what to do", () => {
	const noCountry = toWhatsApp("(512) 436-0832", "");
	assert.ok("error" in noCountry);
	assert.match(noCountry.error, /country code/);
	assert.ok("error" in toWhatsApp("123", "USA"));
	assert.ok("error" in toWhatsApp("", "USA"));
	assert.ok("error" in toWhatsApp(null, "USA"));
	assert.ok("error" in toWhatsApp("call us", "USA"));
});

test("the display form is international", () => {
	const r = toWhatsApp("(512) 436-0832", "USA");
	assert.ok(!("error" in r));
	assert.equal(r.display, "+1 512 436 0832");
});
