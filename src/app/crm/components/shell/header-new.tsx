// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef } from 'react';
import { CirclePlus } from 'lucide-react';
import { MODULES, MODULE_KEYS } from '@/lib/crmTypes';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';

/** The header's New (C header-new.tsx): a new record of any module, from any page; Message opens Compose. */
export function HeaderNew() {
  const { openNew, openCompose } = useRecordSheet();
  // A pick opens the sheet, which takes the focus; the menu mustn't take it back as it closes.
  const picked = useRef(false);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-white hover:text-white hover:bg-zinc-800 hover:border-zinc-800 data-[state=open]:bg-zinc-800 data-[state=open]:text-white"
        >
          <CirclePlus className="size-4 text-white" />
          New
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44"
        onCloseAutoFocus={(e) => {
          if (!picked.current) return;
          picked.current = false;
          e.preventDefault();
        }}
      >
        {MODULE_KEYS.map((module) => {
          const Icon = MODULE_ICONS[module];
          return (
            <DropdownMenuItem
              key={module}
              onSelect={() => {
                picked.current = true;
                if (module === 'messages') openCompose();
                else openNew(module);
              }}
            >
              <Icon />
              {MODULES[module].single}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
