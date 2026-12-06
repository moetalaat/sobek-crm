// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// The Connect tab's MCP card (checklist E2): the clients, their config text and how the token is masked.

export type McpClientId = 'claude' | 'chatgpt' | 'claudecode' | 'cursor' | 'vscode' | 'windsurf' | 'gemini' | 'other';

/** In the order the tabs show. `oauth` clients take the /mcp address; the rest take the token address and a config.
 *  `where` is the text above the config, for the token clients (the OAuth text carries the brand name). */
export const MCP_CLIENTS: { id: McpClientId; name: string; mark: string; mono: boolean; oauth: boolean; where?: string }[] = [
  { id: 'claude', name: 'Claude', mark: '/brands/claude.svg', mono: false, oauth: true },
  { id: 'chatgpt', name: 'ChatGPT', mark: '/brands/openai.svg', mono: true, oauth: true },
  { id: 'claudecode', name: 'Claude Code', mark: '/brands/claudecode.svg', mono: false, oauth: false, where: 'In a terminal' },
  { id: 'cursor', name: 'Cursor', mark: '/brands/cursor.svg', mono: true, oauth: false, where: '~/.cursor/mcp.json' },
  { id: 'vscode', name: 'VS Code', mark: '/brands/vscode.png', mono: false, oauth: false, where: '.vscode/mcp.json, for GitHub Copilot' },
  { id: 'windsurf', name: 'Windsurf', mark: '/brands/windsurf.svg', mono: true, oauth: false, where: '~/.codeium/windsurf/mcp_config.json' },
  { id: 'gemini', name: 'Gemini CLI', mark: '/brands/geminicli.svg', mono: false, oauth: false, where: '~/.gemini/settings.json' },
  {
    id: 'other',
    name: 'Other',
    mark: '/brands/mcp.svg',
    mono: true,
    oauth: false,
    where: 'Any app that takes a Streamable HTTP MCP server: add one with this URL.',
  },
];

/** The brand name as a server name: lowercase, each run of non-alphanumerics a dash, edge dashes trimmed, else "crm". */
export function slugFor(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'crm'
  );
}

/** Plain http on this machine: no hosted app can reach it. */
export function isLocalBase(base: string): boolean {
  return /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(base);
}

/** The API token when it has 32 characters or more. */
export function usableToken(t: string | undefined): string | null {
  return t && t.length >= 32 ? t : null;
}

const json = (o: unknown) => JSON.stringify(o, null, 2);

/** The text to copy for a token client; `url` is {base}/api/mcp/{token}. */
export function mcpSnippet(id: McpClientId, o: { url: string; slug: string }): string {
  const { url, slug } = o;
  switch (id) {
    case 'claudecode':
      return `claude mcp add --transport http ${slug} ${url}`;
    case 'cursor':
      return json({ mcpServers: { [slug]: { url } } });
    case 'vscode':
      return json({ servers: { [slug]: { type: 'http', url } } });
    case 'windsurf':
      return json({ mcpServers: { [slug]: { serverUrl: url } } });
    case 'gemini':
      return json({ mcpServers: { [slug]: { httpUrl: url } } });
    default:
      return url;
  }
}

/** Every occurrence of the secret as 24 dots. */
export function maskSecret(text: string, secret: string): string {
  return secret ? text.split(secret).join('•'.repeat(24)) : text;
}

/** The client whose mark a connected app shows, matched on its name (Claude Code counts as Claude). */
export function connectionClient(name: string): (typeof MCP_CLIENTS)[number] {
  const id: McpClientId = /claude/i.test(name)
    ? 'claude'
    : /chatgpt|openai/i.test(name)
      ? 'chatgpt'
      : /cursor/i.test(name)
        ? 'cursor'
        : /code|copilot/i.test(name)
          ? 'vscode'
          : 'other';
  return MCP_CLIENTS.find((c) => c.id === id)!;
}
