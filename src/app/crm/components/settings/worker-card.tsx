// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyField } from '@/app/crm/components/settings/copy-field';

/** The browser worker (checklist E6). `running` is decided on the server (seen within 120 s of the render); never polled. */
export function WorkerCard({ running, queued }: { running: boolean; queued: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Browser worker</CardTitle>
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground" data-worker={running ? 'running' : 'off'}>
          <span className={`size-2 rounded-full ${running ? 'bg-green-500' : 'bg-muted-foreground/40'}`} />
          {running ? 'Running' : 'Off'}
          {queued ? `, ${queued} queued` : ''}
        </span>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Maps searches, Google positions and LinkedIn people searches run in Chrome, through the scraping proxy.
          Off means it is stopped or can't reach the app. Start it with:
        </p>
        <CopyField label="Worker start command" value="SCRAPER_PROXY=http://host:port pnpm intel" />
      </CardContent>
    </Card>
  );
}
