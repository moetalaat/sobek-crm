// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Calls one of the app's MCP tools over HTTP and prints the JSON result. For working the CRM from a terminal session.
//   node intel/mcp.mjs intel_search '{"query":"plumber","location":"Leeds, UK"}'
import { tool } from "./env.mjs";

const [, , name, args = "{}"] = process.argv;
try {
	console.log(JSON.stringify(await tool(name, JSON.parse(args)), null, 1));
} catch (e) {
	console.log(e.message);
}
