// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Content } from '@/components/layouts/crm/components/content';
import { EmptyState } from '@/app/crm/components/common/empty-state';

// A CRM page that threw: the empty state inside the shell, which keeps working. "Try again" fetches the page from the
// server again as well, so an error thrown there is retried too.
export default function CrmError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="container-fluid">
      <Content className="justify-center">
        <EmptyState
          illustration={33}
          title="Something went wrong"
          className="w-full max-w-[480px]"
          action={
            <Button
              disabled={pending}
              onClick={() =>
                start(() => {
                  router.refresh();
                  reset();
                })
              }
            >
              Try again
            </Button>
          }
        />
      </Content>
    </div>
  );
}
