// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Activity, ChevronRight, Copy, LayoutList, Plus, SquarePen, StickyNote, Tag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ACTIVITY_MODULES, splitTags } from '@/lib/crmTypes';
import type { CrmRecord, Labels, ModuleKey, RecordDetail } from '@/lib/crmTypes';
import { copyText } from '@/lib/copyText';
import { ago } from '@/app/crm/lib/activity';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { identityName, isEmptyValue, panelSections, timelineEntries } from '@/app/crm/lib/record';
import { latestDraft, splitOpenClosed } from '@/app/crm/lib/related';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { AddActivityMenu, aboutLabels } from './add-activity-menu';
import { MessageCard } from './message-card';
import { MessageOfferingCard } from './message-offering-card';
import { NotesBox } from './notes-box';
import { Rows } from './record-details';
import { RelatedRow } from './related-row';

// C app/crm/company/company-records-overview*.tsx: the Overview tab's cards, in the order of checklist C9: the draft
// message, the account's contacts, the deals, what is up next, the notes of an activity, then a card per detail
// section. Beside them (from a records column of 42rem; stacked under them below it) the tags and the last history.
// The panels follow the "N empty fields" toggle of the details column: filled rows, plus the empty ones when it is on.

const NO_ACTIVITY: ModuleKey[] = ['messages', 'tasks', 'meetings', 'calls'];

/** One card with a collapsible heading (C's overview sections) and an optional action on its right. */
function Section({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Collapsible defaultOpen className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
        <CollapsibleTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            className="text-sm text-semibold [&:not(:hover)[data-state=open]]:bg-transparent hover:bg-accent ps-1.5"
          >
            <Icon />
            {title}
            <ChevronRight className="[[data-state=open]_&]:rotate-90" />
          </Button>
        </CollapsibleTrigger>
        {action}
      </div>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}

function RowsCard({ rows, labels, now, empty }: { rows: CrmRecord[]; labels: Labels; now: number; empty: string }) {
  if (!rows.length) return <div className="px-1.5 text-sm text-muted-foreground">{empty}</div>;
  return (
    <Card className="shadow-none divide-y divide-border">
      {rows.map((r) => (
        <RelatedRow key={r.id} record={r} labels={labels} now={now} />
      ))}
    </Card>
  );
}

export function TabOverview({
  detail,
  now,
  showEmpty,
  waReady,
  onChange,
  onTimeline,
}: {
  detail: RecordDetail;
  now: number;
  /** The "N empty fields" toggle is on: the panels show their empty rows too. */
  showEmpty: boolean;
  /** WhatsApp is set up (messages only): the message card offers the send dialog. */
  waReady: boolean;
  onChange(d?: RecordDetail): void;
  /** Opens the Timeline tab. */
  onTimeline(): void;
}) {
  const zone = useTimeZone();
  const sheet = useRecordSheet();
  const { record, labels, related } = detail;
  const { module } = record;
  const name = identityName(record);
  const about = aboutLabels(labels, record.id, name, module);
  const draft = latestDraft(related);
  const contacts = related.filter((r) => r.module === 'contacts');
  const deals = related.filter((r) => r.module === 'deals');
  const upNext = splitOpenClosed(
    related.filter((r) => ACTIVITY_MODULES.includes(r.module)),
    now,
    zone,
  ).open;
  const recent = timelineEntries(detail).slice(0, 4);
  const tags = splitTags(record.data.tags);

  const copy = async () => {
    if (!draft) return;
    if (await copyText(String(draft.data.body ?? ''))) notify.success('Message copied');
    else notify.error("Couldn't copy the message");
  };

  const panels = panelSections(module)
    .map((s) => {
      const filled = s.fields.filter((f) => !isEmptyValue(record.data[f.key]));
      const empty = s.fields.filter((f) => isEmptyValue(record.data[f.key]));
      return { title: s.title, fields: showEmpty ? [...filled, ...empty] : filled };
    })
    .filter((s) => s.fields.length > 0);

  const dealPrefill = module === 'accounts' ? { account: record.id } : { contact: record.id, ...(record.data.account ? { account: record.data.account } : {}) };

  return (
    <div className="@container">
      <div className="grid gap-5 @2xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0 space-y-5">
          {module === 'messages' ? (
            <>
              <MessageCard detail={detail} waReady={waReady} now={now} onChange={onChange} />
              <MessageOfferingCard detail={detail} />
            </>
          ) : null}

          {draft ? (
            <Section
              icon={MODULE_ICONS.messages}
              title="Draft message"
              action={
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/crm/messages/${draft.id}`}>
                      <SquarePen />
                      Edit
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void copy()}>
                    <Copy />
                    Copy
                  </Button>
                </div>
              }
            >
              <Card className="shadow-none">
                <CardContent className="space-y-1.5 p-3.5">
                  <div className="text-sm font-medium text-mono [overflow-wrap:anywhere]">{identityName(draft)}</div>
                  <div className="max-h-48 overflow-auto whitespace-pre-wrap text-sm text-secondary-foreground [overflow-wrap:anywhere]">
                    {draft.data.body ? String(draft.data.body) : <span className="text-muted-foreground">Empty</span>}
                  </div>
                </CardContent>
              </Card>
            </Section>
          ) : null}

          {module === 'accounts' ? (
            <Section
              icon={MODULE_ICONS.contacts}
              title="Contacts"
              action={
                <Button size="sm" variant="outline" onClick={() => sheet.openNew('contacts', { account: record.id }, about)}>
                  <Plus />
                  Add
                </Button>
              }
            >
              <RowsCard rows={contacts} labels={labels} now={now} empty="No contacts" />
            </Section>
          ) : null}

          {module === 'accounts' || module === 'contacts' ? (
            <Section
              icon={MODULE_ICONS.deals}
              title="Deals"
              action={
                <Button size="sm" variant="outline" onClick={() => sheet.openNew('deals', dealPrefill, about)}>
                  <Plus />
                  Add
                </Button>
              }
            >
              <RowsCard rows={deals} labels={labels} now={now} empty="No deals" />
            </Section>
          ) : null}

          {!NO_ACTIVITY.includes(module) ? (
            <Section
              icon={MODULE_ICONS.tasks}
              title="Up next"
              action={<AddActivityMenu onAdd={(m) => sheet.openNew(m, { related: record.id }, about)} />}
            >
              <RowsCard rows={upNext} labels={labels} now={now} empty="Nothing scheduled" />
            </Section>
          ) : null}

          {ACTIVITY_MODULES.includes(module) ? (
            <Section icon={StickyNote} title="Notes">
              <NotesBox recordId={record.id} kind="note" notes={detail.notes} now={now} onChange={onChange} />
            </Section>
          ) : null}

          {panels.map((p) => (
            <Section key={p.title} icon={LayoutList} title={p.title}>
              <Card className="shadow-none">
                <CardContent className="p-3.5">
                  <Rows fields={p.fields} record={record} labels={labels} />
                </CardContent>
              </Card>
            </Section>
          ))}
        </div>

        {module === 'leads' || recent.length ? (
          <div className="min-w-0 space-y-5">
            {module === 'leads' ? (
              <Section icon={Tag} title="Tags">
                {tags.length ? (
                  <div className="flex flex-wrap gap-1.5 px-1.5">
                    {tags.map((t) => (
                      <Badge key={t} variant="outline">
                        {t}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <div className="px-1.5 text-sm text-muted-foreground">No tags</div>
                )}
              </Section>
            ) : null}

            {recent.length ? (
              <Section
                icon={Activity}
                title="Activity"
                action={
                  <Button size="sm" variant="ghost" onClick={onTimeline}>
                    All
                  </Button>
                }
              >
                <Card className="shadow-none">
                  <CardContent className="p-3.5">
                    <ul className="flex flex-col gap-2.5">
                      {recent.map((e) => (
                        <li key={e.id} className="text-sm">
                          <span className="text-xs text-muted-foreground">{ago(e.at, now, zone)}</span>
                          <div className="text-secondary-foreground [overflow-wrap:anywhere]">{e.text}</div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </Section>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
