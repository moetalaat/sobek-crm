// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toAbsoluteUrl } from '@/lib/helpers';

export function EmptyState({
  illustration = 11,
  title,
  text,
  action,
  className,
}: {
  illustration?: number;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('p-8 lg:p-12', className)}>
      <CardContent>
        <div className="grid justify-center py-5">
          <img
            src={toAbsoluteUrl(`/media/illustrations/${illustration}.svg`)}
            className="dark:hidden max-h-[170px]"
            alt=""
          />
          <img
            src={toAbsoluteUrl(`/media/illustrations/${illustration}-dark.svg`)}
            className="light:hidden max-h-[170px]"
            alt=""
          />
        </div>
        <div className="text-lg font-medium text-mono text-center">{title}</div>
        {text ? <div className="text-sm text-secondary-foreground text-center gap-1">{text}</div> : null}
        {action ? <div className="flex justify-center pt-4">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
