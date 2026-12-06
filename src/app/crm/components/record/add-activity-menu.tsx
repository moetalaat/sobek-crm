// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ACTIVITY_MODULES, MODULES } from '@/lib/crmTypes';
import type { Labels, ModuleKey } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';

// The "Add" menu of the Activities tab and the Overview's "Up next" (checklist C9, C12): a task, a meeting or a call
// about this record, in the record sheet.

export function AddActivityMenu({ onAdd }: { onAdd(module: ModuleKey): void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus />
          Add
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ACTIVITY_MODULES.map((m) => {
          const Icon = MODULE_ICONS[m];
          return (
            <DropdownMenuItem key={m} onSelect={() => onAdd(m)}>
              <Icon />
              {MODULES[m].single}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What the record sheet needs to open a new record about this one: the lookup shows its name, not an id. */
export function aboutLabels(labels: Labels, id: number, name: string, module: ModuleKey): Labels {
  return { ...labels, [id]: { name, module } };
}
