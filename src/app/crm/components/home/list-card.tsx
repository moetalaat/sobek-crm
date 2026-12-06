// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardToolbar } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';

/** A home panel: a titled card, an optional link to the whole list, and a body of fixed height that scrolls inside. */
export function ListCard({
  title,
  href,
  linkLabel,
  empty,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  /** Shown when there are no rows. */
  empty: string;
  children: ReactNode[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {href ? (
          <CardToolbar>
            <Button variant="dim" size="sm" asChild>
              <Link href={href}>{linkLabel}</Link>
            </Button>
          </CardToolbar>
        ) : null}
      </CardHeader>
      <CardContent className="p-0">
        {children.length ? (
          <ScrollArea className="h-[300px]">
            <ul className="divide-y">{children}</ul>
          </ScrollArea>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">{empty}</div>
        )}
      </CardContent>
    </Card>
  );
}
