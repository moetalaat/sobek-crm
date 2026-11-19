// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Turns a lead's intel report into an A4 PDF and attaches it to the lead's Offering.
//   node intel/report-pdf.mjs 8 15 12     (CRM record ids)
import { createRequire } from "node:module";
import { APP, CHROME, env, need, tool } from "./env.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

need("API_TOKEN");
const b = await chromium.launch({ executablePath: CHROME });
for (const id of process.argv.slice(2).map(Number)) {
	const res = await fetch(`${APP}/api/intel/report/${id}`, { headers: { authorization: `Bearer ${env.API_TOKEN}` } });
	if (!res.ok) {
		console.log(id, "no report", res.status);
		continue;
	}
	const p = await b.newPage();
	await p.setContent(await res.text(), { waitUntil: "networkidle" });
	const pdf = await p.pdf({ format: "A4", printBackground: true, margin: { top: "14mm", bottom: "14mm", left: "10mm", right: "10mm" } });
	await p.close();
	const name = ((await tool("crm_get", { id })).name || `lead-${id}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
	await tool("crm_save", { id, offerFiles: [{ name: `${name}-search-report.pdf`, mime: "application/pdf", base64: Buffer.from(pdf).toString("base64") }] });
	console.log(id, `${name}-search-report.pdf`, `${Math.round(pdf.length / 1024)} KB`);
}
await b.close();
