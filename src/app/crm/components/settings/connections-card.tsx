// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProviderMark } from '@/app/crm/components/chat/provider-menu';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { jsonFetch } from '@/app/crm/lib/api';
import { connectionClient } from '@/app/crm/lib/mcp-config';
import { fmtDay } from '@/app/crm/lib/time';
import type { Connection } from '@/lib/oauth';

/** Connected apps (checklist E3): the OAuth clients that still hold a token, each with Disconnect. */
export function ConnectionsCard({ connections, now }: { connections: Connection[]; now: number }) {
  const router = useRouter();
  const zone = useTimeZone();
  const { confirm, dialog } = useConfirm();

  async function disconnect(c: Connection) {
    if (!(await confirm({ title: `Disconnect ${c.name}?`, action: 'Disconnect', destructive: true }))) return;
    const res = await jsonFetch(`/api/settings/connections/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
    if (res.ok) notify.success('Disconnected');
    else notify.error("Couldn't disconnect");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected apps</CardTitle>
        {connections.length ? <Badge variant="secondary">{connections.length}</Badge> : null}
      </CardHeader>
      <CardContent className="p-0">
        {connections.length ? (
          <ul className="divide-y divide-border">
            {connections.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <ProviderMark provider={connectionClient(c.name)} className="size-4" />
                <span className="min-w-0 truncate font-medium">{c.name}</span>
                <span className="text-muted-foreground">Connected {fmtDay(c.connected, zone, now)}</span>
                <span className="text-muted-foreground">
                  {c.lastUsed ? `Last used ${fmtDay(c.lastUsed, zone, now)}` : 'Not used yet'}
                </span>
                <Button variant="outline" size="sm" className="ms-auto" onClick={() => void disconnect(c)}>
                  Disconnect
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">None yet</p>
        )}
      </CardContent>
      {dialog}
    </Card>
  );
}
