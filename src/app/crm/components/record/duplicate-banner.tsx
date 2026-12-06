// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { takeDuplicates, type Duplicate } from '@/app/crm/lib/record';

/** sessionStorage, or null where the browser blocks it. */
function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** "Possible duplicate of" and a link to each match (checklist C16): what the record sheet left in sessionStorage when
 *  it created this record, read once on mount (the entry goes); × dismisses it. */
export function DuplicateBanner({ id }: { id: number }) {
  const [dupes, setDupes] = useState<Duplicate[]>([]);

  useEffect(() => {
    const found = takeDuplicates(session(), id);
    // Only a find sets it: React runs this twice in development, and the second run finds the entry gone.
    if (found.length) setDupes(found);
  }, [id]);

  if (!dupes.length) return null;
  return (
    <Alert variant="warning" appearance="light" size="sm" close onClose={() => setDupes([])} className="mb-2.5">
      <AlertIcon>
        <TriangleAlert />
      </AlertIcon>
      <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">
        Possible duplicate of{' '}
        {dupes.map((d, i) => (
          <Fragment key={d.id}>
            {i ? ', ' : null}
            <Link href={`/crm/${d.module}/${d.id}`} className="font-medium underline underline-offset-2">
              {d.name}
            </Link>
          </Fragment>
        ))}
      </AlertTitle>
    </Alert>
  );
}
