// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { agentTools, INSTRUCTIONS } from "./agent/tools";

// The MCP server: the shared tool list and instructions (src/lib/agent/tools.ts), unchanged.
export function buildMcpServer(): McpServer {
	const server = new McpServer({ name: "sobek", version: "1.0.0" }, { instructions: INSTRUCTIONS() });
	for (const t of agentTools()) {
		server.registerTool(t.name, { title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations }, (args: Record<string, unknown>) => t.run(args));
	}
	return server;
}
