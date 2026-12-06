// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Content } from '@/components/layouts/crm/components/content';
import { EmptyState } from '@/app/crm/components/common/empty-state';

// A CRM page that called notFound(): the empty state inside the shell.
export default function CrmNotFound() {
  return (
    <div className="container-fluid">
      <Content className="justify-center">
        <EmptyState
          illustration={33}
          title="Page not found"
          className="w-full max-w-[480px]"
          action={
            <Button asChild>
              <Link href="/crm">Go to the CRM</Link>
            </Button>
          }
        />
      </Content>
    </div>
  );
}
