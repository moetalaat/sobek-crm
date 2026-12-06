// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { Fragment, useState } from 'react';
import { ChevronRight, Lightbulb, SquarePen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MODULES, OFFER_MODULES, fieldOf, initials } from '@/lib/crmTypes';
import type { CrmRecord, Field, Labels, RecordDetail } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { cardFields, identityName, identitySubtitle, isEmptyValue, pickerFields, progress } from '@/app/crm/lib/record';
import { FieldValue } from '@/app/crm/components/common/field-value';
import { NotesBox } from './notes-box';
import { ProgressMeter } from './progress-meter';
import { QuickMenu } from './quick-menu';

// C app/crm/company/company-extended.tsx and company-extended-details*.tsx: the details column. "Details" holds the
// identity (checklist C3), the progress meter (C4), the quick menus (C5) and the first section's fields as label/value
// rows, the empty ones behind the "N empty fields" toggle; "Findings" is for leads, contacts, accounts and deals.
// Left out of C's: the field icons, the copy buttons and the Lists section.

const PERSON = new Set(['leads', 'contacts', 'accounts']);

/** Initials for people and accounts (round, accounts square); the module's icon for anything else. */
function IdentityAvatar({ record }: { record: CrmRecord }) {
  if (PERSON.has(record.module)) {
    const square = record.module === 'accounts';
    return (
      <Avatar className={cn('size-12', square && 'rounded-md')}>
        <AvatarFallback className={cn('text-sm font-semibold', square && 'rounded-md')}>
          {initials(identityName(record))}
        </AvatarFallback>
      </Avatar>
    );
  }
  const Icon = MODULE_ICONS[record.module];
  return (
    <Avatar className="size-12 rounded-md">
      <AvatarFallback className="rounded-md">
        <Icon className="size-5 text-primary" />
      </AvatarFallback>
    </Avatar>
  );
}

/** A card's fields as label/value rows; the Overview's panels use it too. */
export function Rows({ fields, record, labels }: { fields: Field[]; record: CrmRecord; labels: Labels }) {
  return (
    <div className="grid grid-cols-5 gap-2.5">
      {fields.map((f) => {
        const long = f.type === 'textarea' && !isEmptyValue(record.data[f.key]);
        return (
          <Fragment key={f.key}>
            <div data-field-row className={cn('pt-0.5 text-muted-foreground', long ? 'col-span-5' : 'col-span-2')}>
              {f.label}
            </div>
            {long ? (
              // The full text, wrapped, in a box that scrolls: a description is what the owner reads here.
              <div className="col-span-5 max-h-48 min-w-0 overflow-auto whitespace-pre-wrap text-mono [overflow-wrap:anywhere]">
                {String(record.data[f.key])}
              </div>
            ) : (
              <div className="col-span-3 min-w-0 truncate pt-0.5 text-mono">
                <FieldValue field={f} value={record.data[f.key]} labels={labels} />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

export function RecordDetails({
  detail,
  emptyCount,
  now,
  showEmpty,
  onShowEmpty,
  onEdit,
  onSaved,
}: {
  detail: RecordDetail;
  /** The server's clock when it rendered the page, for "ago". */
  now: number;
  /** Empty fields on this card and the Overview panels; the toggle shows them on both. */
  emptyCount: number;
  showEmpty: boolean;
  onShowEmpty(show: boolean): void;
  onEdit(): void;
  /** A change landed: the detail the server returned, or nothing when it couldn't be read back. */
  onSaved(d?: RecordDetail): void;
}) {
  const { record, labels } = detail;
  const { module } = record;
  const def = MODULES[module];
  const [open, setOpen] = useState(true);
  const subtitle = identitySubtitle(record, labels);
  const meter = def.kanban ? progress(module, record.data[def.kanban]) : null;
  const meterLabel = def.kanban ? (fieldOf(module, def.kanban)?.label ?? def.kanban) : '';
  const pickers = pickerFields(module);
  const fields = cardFields(module);
  const filled = fields.filter((f) => !isEmptyValue(record.data[f.key]));
  const empty = fields.filter((f) => isEmptyValue(record.data[f.key]));
  const findings = OFFER_MODULES.includes(module);
  const findingCount = detail.notes.filter((n) => n.kind === 'finding').length;
  const Icon = MODULE_ICONS[module];

  return (
    <Tabs defaultValue="details" className="min-w-0 grow text-sm">
      <TabsList
        variant="line"
        aria-label="Details"
        className="px-5 gap-6 bg-transparent [&_button]:border-b [&_button_svg]:size-3.5"
      >
        <TabsTrigger value="details">
          <Icon /> Details
        </TabsTrigger>
        {findings ? (
          <TabsTrigger value="findings">
            <Lightbulb />
            Findings
            {findingCount ? (
              <Badge variant="warning" size="xs">
                {findingCount}
              </Badge>
            ) : null}
          </TabsTrigger>
        ) : null}
      </TabsList>
      <ScrollArea className="w-full lg:h-[calc(100vh-10rem)]">
        <div className="px-5 py-2">
          <TabsContent value="details" className="space-y-4">
            <div className="flex items-start gap-3">
              <IdentityAvatar record={record} />
              <div className="min-w-0 grow pt-1">
                <div className="text-base font-semibold text-mono [overflow-wrap:anywhere]">{identityName(record)}</div>
                {subtitle ? <div className="text-muted-foreground [overflow-wrap:anywhere]">{subtitle}</div> : null}
              </div>
              <Button size="sm" variant="ghost" mode="icon" aria-label="Edit all fields" title="Edit (E)" onClick={onEdit}>
                <SquarePen />
              </Button>
            </div>

            {meter ? <ProgressMeter label={meterLabel} {...meter} /> : null}

            {pickers.length ? (
              <div className="flex flex-wrap gap-2">
                {pickers.map((f) => (
                  <QuickMenu key={f.key} record={record} field={f} onSaved={onSaved} />
                ))}
              </div>
            ) : null}

            {fields.length || emptyCount ? (
              <>
                <Separator />
                <div className="space-y-2">
                  {fields.length ? (
                    <Collapsible className="relative space-y-2" open={open} onOpenChange={setOpen}>
                      <CollapsibleTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-sm text-semibold [&:not(:hover)[data-state=open]]:bg-transparent hover:bg-accent ps-1.5 -ms-1.5"
                        >
                          <ChevronRight className="[[data-state=open]_&]:rotate-90" />
                          {def.sections[0].title}
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <Rows fields={filled} record={record} labels={labels} />
                      </CollapsibleContent>
                    </Collapsible>
                  ) : null}

                  {emptyCount ? (
                    <Collapsible className="relative space-y-2" open={showEmpty} onOpenChange={onShowEmpty}>
                      <CollapsibleContent>
                        <Rows fields={empty} record={record} labels={labels} />
                      </CollapsibleContent>
                      <CollapsibleTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-xs p-1 h-auto text-semibold [&:not(:hover)[data-state=open]]:bg-transparent hover:bg-accent"
                        >
                          {showEmpty ? 'Hide empty fields' : `${emptyCount} empty ${emptyCount === 1 ? 'field' : 'fields'}`}
                          <ChevronRight className={cn(showEmpty && '-rotate-90')} />
                        </Button>
                      </CollapsibleTrigger>
                    </Collapsible>
                  ) : null}
                </div>
              </>
            ) : null}
          </TabsContent>
          {findings ? (
            <TabsContent value="findings">
              <NotesBox recordId={record.id} kind="finding" notes={detail.notes} now={now} onChange={onSaved} />
            </TabsContent>
          ) : null}
        </div>
      </ScrollArea>
    </Tabs>
  );
}
