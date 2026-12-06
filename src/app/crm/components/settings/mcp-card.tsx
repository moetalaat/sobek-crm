// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import { BRAND } from '@/brand';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProviderMark } from '@/app/crm/components/chat/provider-menu';
import { CopyField } from '@/app/crm/components/settings/copy-field';
import { MCP_CLIENTS, isLocalBase, mcpSnippet, slugFor, type McpClientId } from '@/app/crm/lib/mcp-config';

/** Connect an AI app (checklist E2). The picked client and the token's reveal live here, so leaving the tab resets both. */
export function McpCard({ base, token }: { base: string; token: string | null }) {
  const [pick, setPick] = useState<McpClientId>('claude');
  const [reveal, setReveal] = useState(false);
  const client = MCP_CLIENTS.find((c) => c.id === pick) ?? MCP_CLIENTS[0];
  const local = isLocalBase(base);
  const url = token ? `${base}/api/mcp/${token}` : null;
  const text = url ? mcpSnippet(client.id, { url, slug: slugFor(BRAND.name) }) : '';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect an AI app</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={pick} onValueChange={(v) => (setPick(v as McpClientId), setReveal(false))}>
          <div className="overflow-x-auto pb-1 contain-inline-size">
            <TabsList variant="button" className="min-w-max">
              {MCP_CLIENTS.map((c) => (
                <TabsTrigger key={c.id} value={c.id} className="gap-1.5 px-2.5 py-1.5 text-sm">
                  <ProviderMark provider={c} className="size-4" />
                  {c.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>

        {client.oauth && local ? (
          <div className="space-y-3 text-sm">
            <p>
              {client.name} reaches {BRAND.name} over the internet, so it needs a public HTTPS address first.
            </p>
            <ol className="list-decimal space-y-3 ps-5">
              <li className="space-y-2">
                <p>Install cloudflared, then run</p>
                <CopyField label="Tunnel command" value={`cloudflared tunnel --url ${base}`} />
              </li>
              <li>Set PUBLIC_URL in .env to the https address it prints, and restart.</li>
              <li>Open this page at that address.</li>
            </ol>
          </div>
        ) : client.oauth ? (
          <div className="space-y-3 text-sm">
            <p>
              {client.id === 'claude'
                ? `claude.ai, Settings, Connectors, Add custom connector. Paste this URL, then Connect and allow it with your ${BRAND.name} password.`
                : `ChatGPT, Settings, Apps, Advanced settings: turn on Developer mode, then Create app with this URL and OAuth, and allow it with your ${BRAND.name} password.`}
            </p>
            <CopyField label="Connector address" value={`${base}/mcp`} />
          </div>
        ) : token ? (
          <div className="space-y-3 text-sm">
            <p>{client.where}</p>
            <CopyField
              label={`${client.name} configuration`}
              value={text}
              block={client.id !== 'other'}
              secret={token}
              revealed={reveal}
              onReveal={() => setReveal((r) => !r)}
            />
          </div>
        ) : (
          <p className="text-sm">Set API_TOKEN in .env (32 characters or more) and restart the app.</p>
        )}
      </CardContent>
    </Card>
  );
}
