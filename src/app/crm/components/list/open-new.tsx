// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useRef } from 'react';
import type { Labels, ModuleKey, Values } from '@/lib/crmTypes';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { useNavHistory } from '@/app/crm/components/shell/nav-memory';

/**
 * `/crm/<module>/new`: opens the new-record sheet over the list once. Leaving it without saving goes back where the
 * owner came from (the in-app Back, else the list), in place of the `/new` URL; a save lands on the new record.
 */
export function OpenNew({ module, values, labels }: { module: ModuleKey; values: Values; labels: Labels }) {
  const { openNew } = useRecordSheet();
  const { back } = useNavHistory();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    openNew(module, values, labels, () => back(`/crm/${module}`, { replace: true }));
  }, [module, values, labels, openNew, back]);

  return null;
}
