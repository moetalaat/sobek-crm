// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRightLeft, Check, ChevronDown, ChevronUp, Copy, Ellipsis, PencilLine, Plus, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ContentHeader } from '@/components/layouts/crm/components/content-header';
import { MODULES, OFFER_MODULES, isClosed } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { ago } from '@/app/crm/lib/activity';
import { recordHeading } from '@/app/crm/lib/record';
import { useTimeZone } from '@/app/crm/components/common/time-zone';

// C app/crm/company/page-header.tsx: the record's heading in the content header, its actions and the ⋯ menu
// (checklist C2). The logo and the favourite star are left out; under 640 px the actions show their icons only.

const ACTION = 'max-sm:w-7 max-sm:px-0';
const LABEL = 'max-sm:sr-only';

export type RecordActions = {
  back(): void;
  edit(): void;
  duplicate(): void;
  go(id: number): void;
  message(): void;
  convert(): void;
  complete(): void;
  remove(): void;
};

export function RecordHeader({ detail, now, actions }: { detail: RecordDetail; now: number; actions: RecordActions }) {
  const zone = useTimeZone();
  const { record, prev, next } = detail;
  const { module } = record;
  const single = MODULES[module].single.toLowerCase();
  const offers = OFFER_MODULES.includes(module);
  const source = record.data.source ? String(record.data.source) : null;
  const line = `Updated ${ago(record.updatedAt, now, zone)}${source ? ` · Found on ${source}` : ''}`;
  const industry = record.data.industry ? String(record.data.industry) : null;
  const newOffering = `/crm/offerings/new?${new URLSearchParams({ related: String(record.id), ...(industry ? { industry } : {}) })}`;
  // A pick that opens the sheet or the confirm hands them the focus; the menu mustn't take it back as it closes.
  const picked = useRef(false);
  const pick = (run: () => void) => () => {
    picked.current = true;
    run();
  };

  return (
    <ContentHeader className="min-w-0 gap-2.5">
      <div className="flex min-w-0 grow items-center gap-2">
        <Button variant="ghost" mode="icon" size="sm" className="-ms-1.5" aria-label="Back" title="Back (Esc)" onClick={actions.back}>
          <ArrowLeft />
        </Button>
        {/* Under lg the content header is in the page's flow, where a long heading would widen the page: the text
            has no width of its own (inline-size containment) and takes what the actions leave. */}
        <div className="min-w-0 grow contain-inline-size">
          <h1 className="truncate text-sm font-semibold text-mono">{recordHeading(record)}</h1>
          <p className="truncate text-xs text-muted-foreground">{line}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {offers ? (
          <Button size="sm" className={ACTION} title="Message" onClick={actions.message}>
            <Send />
            <span className={LABEL}>Message</span>
          </Button>
        ) : null}
        {offers ? (
          <Button asChild variant="outline" size="sm" className={ACTION} title="Add offering">
            <Link href={newOffering}>
              <Plus />
              <span className={LABEL}>Add offering</span>
            </Link>
          </Button>
        ) : null}
        {module === 'leads' ? (
          <Button variant="outline" size="sm" className={ACTION} title="Convert" onClick={actions.convert}>
            <ArrowRightLeft />
            <span className={LABEL}>Convert</span>
          </Button>
        ) : null}
        {module === 'tasks' && !isClosed(record) ? (
          <Button size="sm" className={ACTION} title="Complete" onClick={actions.complete}>
            <Check />
            <span className={LABEL}>Complete</span>
          </Button>
        ) : null}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" mode="icon" size="sm" aria-label="More" title="More">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-[200px]"
            onCloseAutoFocus={(e) => {
              if (!picked.current) return;
              picked.current = false;
              e.preventDefault();
            }}
          >
            <DropdownMenuItem onSelect={pick(actions.edit)}>
              <PencilLine />
              Edit all fields
              <DropdownMenuShortcut>E</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={pick(actions.duplicate)}>
              <Copy />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!prev} onSelect={() => prev && actions.go(prev)}>
              <ChevronUp />
              Previous {single}
              <DropdownMenuShortcut>K</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!next} onSelect={() => next && actions.go(next)}>
              <ChevronDown />
              Next {single}
              <DropdownMenuShortcut>J</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={pick(actions.remove)}>
              <Trash2 />
              Delete {single}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </ContentHeader>
  );
}
