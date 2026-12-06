// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState } from '@/app/crm/components/common/empty-state';
import { Button } from '@/components/ui/button';

// "Try again" fetches the page from the server again as well, so an error thrown there is retried too.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex grow items-center justify-center p-5">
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
    </div>
  );
}
