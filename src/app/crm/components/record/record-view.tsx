// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Grid2x2Check, History, ListTodo, Mail, Package, Paperclip, Radar, StickyNote } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Content } from '@/components/layouts/crm/components/content';
import { MODULES } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { composePrefill } from '@/app/crm/lib/compose';
import { readHistory, writeHistory } from '@/app/crm/lib/history';
import { emptyCount, identityName, recordTabs, type TabKey } from '@/app/crm/lib/record';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { useNavHistory } from '@/app/crm/components/shell/nav-memory';
import { useShortcut } from '@/app/crm/components/shell/use-shortcut';
import { ConvertDialog } from './convert-dialog';
import { DuplicateBanner } from './duplicate-banner';
import { NotesBox } from './notes-box';
import { OfferingCard } from './offering-card';
import { RecordDetails } from './record-details';
import { RecordHeader, type RecordActions } from './record-header';
import { TabActivities } from './tab-activities';
import { TabMessages } from './tab-messages';
import { TabOffering } from './tab-offering';
import { IntelTab } from '../intel/intel-tab';
import { TabOverview } from './tab-overview';
import { TabTimeline } from './tab-timeline';

// C app/crm/company/company.tsx and company-records.tsx: the record page. The records column (its tabs) and the 500 px details
// column sit side by side from lg and stack below it, where the scroll areas take their natural height (checklist C1, C8).

const TAB_ICONS: Record<TabKey, LucideIcon> = {
  overview: Grid2x2Check,
  intel: Radar,
  offering: Package,
  files: Paperclip,
  activities: ListTodo,
  messages: Mail,
  notes: StickyNote,
  timeline: History,
};

/** Drops a gone record's URLs from the in-app history, so Back never lands on its 404. */
function forget(path: string) {
  try {
    const storage = window.sessionStorage;
    writeHistory(
      storage,
      readHistory(storage).filter((url) => url.split('?')[0] !== path),
    );
  } catch {
    // Storage blocked: Back falls back to the module list.
  }
}

export function RecordView({
  detail: initial,
  waReady,
  tab: initialTab,
  now,
}: {
  detail: RecordDetail;
  /** WhatsApp is set up (messages only); the message page's send button uses it. */
  waReady: boolean;
  tab: TabKey;
  /** The server's clock when it rendered the page, for "Updated <ago>". */
  now: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sheet = useRecordSheet();
  const nav = useNavHistory();
  const { confirm, dialog } = useConfirm();

  // The server's detail, replaced by what a save returns until the refresh brings the next one.
  const [detail, setDetail] = useState(initial);
  const [shown, setShown] = useState(initial);
  if (shown !== initial) {
    setShown(initial);
    setDetail(initial);
  }
  // The open tab, kept in `?tab=`; the URL's wins when it changes.
  const [tab, setTab] = useState(initialTab);
  const [urlTab, setUrlTab] = useState(initialTab);
  if (urlTab !== initialTab) {
    setUrlTab(initialTab);
    setTab(initialTab);
  }
  const [showEmpty, setShowEmpty] = useState(false);
  const [converting, setConverting] = useState(false);
  // A completion or a delete under way: a second press does nothing.
  const busy = useRef(false);

  const { record, labels, prev, next } = detail;
  const { module } = record;
  const def = MODULES[module];
  const list = `/crm/${module}`;
  const tabs = recordTabs(module, detail);

  /** After a change: show the detail the server returned, then refresh the page and the nav counts (C1). */
  const saved = (d?: RecordDetail) => {
    if (d) setDetail(d);
    router.refresh();
  };

  /** Off to `href` when this record is gone (deleted or converted), leaving no way back to it. */
  const leave = (href: string) => {
    forget(pathname);
    router.replace(href);
    router.refresh();
  };

  const complete = async () => {
    if (busy.current) return;
    busy.current = true;
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${record.id}`, {
      method: 'PATCH',
      json: { data: { status: 'Completed' } },
    });
    busy.current = false;
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't save"));
      return;
    }
    saved(res.data);
    notify.success('Task completed');
  };

  const remove = async () => {
    if (busy.current) return;
    const ok = await confirm({
      title: `Delete ${identityName(record)}?`,
      action: `Delete ${def.single.toLowerCase()}`,
      destructive: true,
    });
    if (!ok || busy.current) return;
    busy.current = true;
    const res = await jsonFetch(`/api/crm/records/${record.id}`, { method: 'DELETE' });
    if (!res.ok) {
      busy.current = false;
      notify.error(errorText(res.errors, "Couldn't delete"));
      return;
    }
    notify.success(`${def.single} deleted`);
    leave(list);
  };

  const actions: RecordActions = {
    back: () => nav.back(list),
    edit: () => sheet.openEdit(record, labels),
    duplicate: () => sheet.openNew(module, record.data, labels),
    go: (id) => router.push(`/crm/${module}/${id}`),
    message: () =>
      sheet.openCompose(composePrefill(record), {
        ...labels,
        [record.id]: { name: identityName(record), module },
      }),
    convert: () => setConverting(true),
    complete: () => void complete(),
    remove: () => void remove(),
  };

  // Off while typing, with a modifier held, or while a dialog (the sheet among them) or a menu is open.
  useShortcut('Escape', actions.back);
  useShortcut('e', actions.edit);
  useShortcut('k', () => prev && actions.go(prev));
  useShortcut('j', () => next && actions.go(next));

  const pickTab = (value: string) => {
    const key = value as TabKey;
    setTab(key);
    const params = new URLSearchParams(window.location.search);
    if (key === 'overview') params.delete('tab');
    else params.set('tab', key);
    const query = params.toString();
    router.replace(`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
  };

  return (
    <>
      <RecordHeader detail={detail} now={now} actions={actions} />
      <Content className="grid py-0">
        <div className="grow overflow-x-auto">
          <div className="p-0 flex grow max-lg:flex-col">
            <div className="flex grow min-w-0 lg:border-e border-border">
              <Tabs value={tab} onValueChange={pickTab} className="min-w-0 grow text-sm">
                {/* Up to seven tabs and their counts. Beside the details column (lg to 2xl) the strip drops its icons
                    and closes up, so at 1280 (a column of about 530 px) all seven fit while none shows a count.
                    Whenever the tabs don't fit, the scrollbar stays in view under the strip, not only on hover. */}
                <ScrollArea
                  type="auto"
                  className="[&:has([data-slot=scroll-area-scrollbar][data-orientation=horizontal])]:pb-2"
                >
                  <TabsList
                    variant="line"
                    aria-label="Record"
                    className="px-5 gap-6 bg-transparent [&_button]:border-b [&_button_svg]:size-4 [&_button]:text-secondary-foreground lg:max-2xl:gap-4 lg:max-2xl:[&_button_svg]:hidden"
                  >
                    {tabs.map(({ key, label, count }) => {
                      const Icon = TAB_ICONS[key];
                      return (
                        <TabsTrigger key={key} value={key}>
                          <Icon />
                          {label}
                          {count ? (
                            <Badge variant="primary" size="xs">
                              {count}
                            </Badge>
                          ) : null}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>

                <ScrollArea className="w-full lg:h-[calc(100vh-10rem)]">
                  <div className="px-5 py-2">
                    <DuplicateBanner key={record.id} id={record.id} />
                    {tabs.map(({ key }) => (
                      <TabsContent key={key} value={key}>
                        {key === 'overview' ? (
                          <TabOverview
                            detail={detail}
                            now={now}
                            showEmpty={showEmpty}
                            waReady={waReady}
                            onChange={saved}
                            onTimeline={() => pickTab('timeline')}
                          />
                        ) : key === 'activities' ? (
                          <TabActivities detail={detail} now={now} />
                        ) : key === 'messages' ? (
                          <TabMessages detail={detail} now={now} />
                        ) : key === 'offering' ? (
                          <TabOffering detail={detail} now={now} onChange={saved} />
                        ) : key === 'intel' ? (
                          <IntelTab key={record.id} record={record} onSaved={() => saved()} />
                        ) : key === 'files' ? (
                          <OfferingCard detail={detail} title="Files" editOffer={false} onChange={saved} />
                        ) : key === 'notes' ? (
                          <NotesBox recordId={record.id} kind="note" notes={detail.notes} now={now} onChange={saved} />
                        ) : key === 'timeline' ? (
                          <TabTimeline detail={detail} now={now} />
                        ) : null}
                      </TabsContent>
                    ))}
                  </div>
                </ScrollArea>
              </Tabs>
            </div>
            <div className="flex shrink-0 lg:w-[360px] xl:w-[500px] max-lg:border-t border-border">
              <RecordDetails
                detail={detail}
                now={now}
                emptyCount={emptyCount(record)}
                showEmpty={showEmpty}
                onShowEmpty={setShowEmpty}
                onEdit={actions.edit}
                onSaved={saved}
              />
            </div>
          </div>
        </div>
      </Content>
      {module === 'leads' ? (
        <ConvertDialog
          lead={record}
          open={converting}
          onOpenChange={setConverting}
          onConverted={(contactId) => leave(`/crm/contacts/${contactId}`)}
        />
      ) : null}
      {dialog}
    </>
  );
}
