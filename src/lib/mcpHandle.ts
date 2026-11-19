// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import "server-only";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { BRAND } from "@/brand";
import { asActor } from "./crmLog";
import { buildMcpServer } from "./mcp";

/** One stateless MCP exchange. Everything changed through MCP is credited to the agent in the activity feed. */
export async function handleMcp(req: Request): Promise<Response> {
	const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
	const server = buildMcpServer();
	await server.connect(transport);
	const res = await asActor(BRAND.agent, () => transport.handleRequest(req));
	void server.close();
	return res;
}
