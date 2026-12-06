// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ActivityItem } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';

export type LeftOff = { entry: ActivityItem; ago: string; since: { count: number; actors: (string | null)[] } };

/** "You left off": the owner's newest entry, a way back to its record, and what others did since. */
export function LeftOffCard({ left }: { left: LeftOff }) {
  const { entry, since } = left;
  const Icon = MODULE_ICONS[entry.module];
  const names = since.actors.filter((a): a is string => !!a).join(', ');
  return (
    <Card className="mb-6">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            You left off <span className="font-normal">· {left.ago}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="text-foreground">{entry.text}</span>
            {entry.recordId !== null ? (
              <Link href={`/crm/${entry.module}/${entry.recordId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                <Icon className="size-3.5" />
                {entry.recordName}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 text-muted-foreground" title="Deleted">
                <Icon className="size-3.5" />
                {entry.recordName}
              </span>
            )}
          </div>
          {since.count > 0 ? (
            <div className="text-xs text-muted-foreground">
              Since then: {since.count} {since.count === 1 ? 'change' : 'changes'}
              {names ? ` by ${names}` : ''}
            </div>
          ) : null}
        </div>
        {entry.recordId !== null ? (
          <Button asChild variant="outline" size="sm">
            <Link href={`/crm/${entry.module}/${entry.recordId}`}>Continue →</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
