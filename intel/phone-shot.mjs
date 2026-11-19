// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Screenshot of a site as an iPhone sees it, for proof in a pitch. Prints the file path.
//   node intel/phone-shot.mjs https://example.com out.png
import { createRequire } from "node:module";
import { CHROME } from "./env.mjs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright-core");

const [, , url, out] = process.argv;
const b = await chromium.launch({ executablePath: CHROME });
const ctx = await b.newContext({ ...devices["iPhone 13"] });
const p = await ctx.newPage();
await p.goto(url, { waitUntil: "networkidle", timeout: 45000 }).catch(() => {});
await p.waitForTimeout(2000);
await p.screenshot({ path: out });
await b.close();
console.log(out);
