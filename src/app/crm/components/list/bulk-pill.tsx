// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Children, Fragment } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

// The bar over a list's ticked rows (checklist B4), C app/store-inventory/tables/customer-list.tsx's BottomActionBar:
// floating at the bottom centre with "n selected", the actions (a separator between each) and ✕ to untick them all.

export function BulkPill({ count, onClear, children }: { count: number; onClear(): void; children: ReactNode }) {
  return (
    <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-300">
      <div className="dark bg-zinc-950 text-white rounded-xl px-2 py-1 shadow-lg border">
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="text-sm font-medium whitespace-nowrap ps-3 pe-1">{count} selected</span>
          <Separator className="h-10" orientation="vertical" />
          {Children.toArray(children).map((action, i) => (
            <Fragment key={i}>
              {i ? <Separator className="h-8 bg-zinc-700" orientation="vertical" /> : null}
              {action}
            </Fragment>
          ))}
          <Separator className="h-8 bg-zinc-700" orientation="vertical" />
          <Button variant="ghost" size="sm" mode="icon" onClick={onClear} aria-label="Clear selection" title="Clear selection">
            <X />
          </Button>
        </div>
      </div>
    </div>
  );
}
