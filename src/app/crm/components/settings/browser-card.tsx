// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Browser control (checklist E6): static text about the browser the assistant needs for research. */
export function BrowserCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Browser control</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Research means opening a lead's site, LinkedIn, reviews and rivals the way a customer would. Without a browser the
          assistant does CRM work and drafting only, and says which checks are still open.
        </p>
        <ul className="list-disc space-y-1 ps-5">
          <li>
            <b>Claude:</b> the Claude in Chrome extension.
          </li>
          <li>
            <b>Claude Code:</b> <code className="rounded bg-muted px-1 py-0.5 text-xs">claude --chrome</code>
          </li>
          <li>
            <b>Other apps:</b> a browser MCP server, such as Playwright MCP.
          </li>
          <li>
            <b>Built-in assistant:</b> reads pages, can't click or sign in.
          </li>
        </ul>
      </CardContent>
    </Card>
  );
}
