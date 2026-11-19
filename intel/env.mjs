// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Shared setup for the scripts in intel/: reads .env, finds the app and calls its MCP tools.
import fs from "node:fs";

for (const line of fs.existsSync(".env") ? fs.readFileSync(".env", "utf8").split(/\r?\n/) : []) {
	const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
	if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
export const env = process.env;

/** Where the app runs. The worker can run on another computer than the app: point APP_URL at it. */
export const APP = (env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

/** Chrome or Chromium to drive. Defaults to the usual install path for this OS. */
export const CHROME =
	env.CHROME_PATH ||
	(process.platform === "win32"
		? "C:/Program Files/Google/Chrome/Application/chrome.exe"
		: process.platform === "darwin"
			? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
			: "/usr/bin/google-chrome");

export function need(...keys) {
	const missing = keys.filter((k) => !env[k]);
	if (missing.length) {
		console.error(`Missing in .env: ${missing.join(", ")}`);
		process.exit(1);
	}
}

/** Calls one of the app's MCP tools and returns its parsed JSON result. */
export async function tool(name, args = {}) {
	need("API_TOKEN");
	const r = await fetch(`${APP}/api/mcp/${env.API_TOKEN}`, {
		method: "POST",
		headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
	});
	const j = await r.json();
	const t = j.result?.content?.[0]?.text ?? JSON.stringify(j.error ?? j);
	try {
		return JSON.parse(t);
	} catch {
		throw new Error(t.slice(0, 300));
	}
}
