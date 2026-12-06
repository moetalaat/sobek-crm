// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { SearchDialog } from '@/partials/dialogs/search/search-dialog';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { useShortcut } from './use-shortcut';

/** The header's Search button; Ctrl/Cmd+K opens the same dialog, also while typing. */
export function HeaderSearch() {
  const [open, setOpen] = useState(false);
  useShortcut('k', () => setOpen(true), { meta: true, whileTyping: true });

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Search />
        Search
        <Kbd size="xs" className="hidden md:inline-flex">
          Ctrl K
        </Kbd>
      </Button>
      <SearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
