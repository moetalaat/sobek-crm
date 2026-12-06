// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { SiteFacts } from '@/lib/intel/types';
import { TONE_BAR, scoreTone } from '@/app/crm/lib/intel';

// D9: the business's own website, as the audit scored it, and the facts behind the on-page score.

function ScoreRow({ label, value, speed = false }: { label: string; value: number | null; speed?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-sm text-muted-foreground">{label}</span>
      <Progress value={value ?? 0} className="min-w-0 grow" indicatorClassName={TONE_BAR[scoreTone(value, speed)]} />
      <span className="w-8 shrink-0 text-end text-sm tabular-nums text-mono">{value ?? '–'}</span>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <span className="w-32 shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 text-sm text-mono [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

export function SiteCard({ site, domain }: { site: SiteFacts; domain: string | null }) {
  const { scores } = site;
  return (
    <Card>
      <CardHeader>
        <CardHeading>
          <CardTitle>Their website</CardTitle>
        </CardHeading>
        {domain ? (
          <CardToolbar>
            <span className="text-sm text-muted-foreground">{domain}</span>
          </CardToolbar>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2.5">
          <ScoreRow label="Overall" value={site.overall} />
          <ScoreRow label="On-page" value={scores.onPage} />
          <ScoreRow label="Technical" value={scores.technical} />
          <ScoreRow label="Content" value={scores.content} />
          <ScoreRow label="Images" value={scores.images} />
          <ScoreRow label="Mobile" value={scores.mobile} />
          <ScoreRow label="Speed" value={site.speedScore} speed />
        </div>
        <div className="space-y-2 border-t border-border pt-4">
          <Fact label="Title">{site.title || <span className="text-muted-foreground">Missing</span>}</Fact>
          <Fact label="Description">{site.metaDescription || <span className="text-muted-foreground">Missing</span>}</Fact>
          <Fact label="Main heading">{site.h1[0] || <span className="text-muted-foreground">Missing</span>}</Fact>
          <Fact label="Words on page">{site.wordCount.toLocaleString('en-US')}</Fact>
        </div>
      </CardContent>
    </Card>
  );
}
