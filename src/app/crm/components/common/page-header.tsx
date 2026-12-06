// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ContentHeader } from '@/components/layouts/crm/components/content-header';

// C app/crm/companies/page-header.tsx, subtracted to the icon, the title, the count and the actions.
// Not a client component, so server pages can pass the icon.

export function PageHeader({
  icon: Icon,
  title,
  count,
  children,
}: {
  icon: LucideIcon;
  title: string;
  count?: number;
  children?: ReactNode;
}) {
  return (
    <ContentHeader>
      <h1 className="inline-flex items-center gap-2.5 text-sm font-semibold">
        <Icon className="size-4 text-primary" />
        {title}
        {count !== undefined ? (
          <Badge variant="secondary" className="text-xs">
            {count}
          </Badge>
        ) : null}
      </h1>
      <div className="flex items-center gap-2.5">{children}</div>
    </ContentHeader>
  );
}
