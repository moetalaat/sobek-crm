// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fieldOf, subtitle } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { createLatest } from '@/app/crm/lib/latest';
import type { PipeCard } from '@/app/crm/lib/pipeline';
import { ChannelIcons } from '@/app/crm/components/common/channel-icons';
import { FieldValue } from '@/app/crm/components/common/field-value';
import { notify } from '@/app/crm/components/common/notify';
import { QuickMenu } from '@/app/crm/components/record/quick-menu';
import { LeadDetails } from './lead-details';
import { LeadFindings } from './lead-findings';
import { LeadMessages } from './lead-messages';
import { LeadPitch } from './lead-pitch';

// The lead sheet (checklist D2): a quick view of a lead beside the board, modal like the record sheet. The URL stays
// `/crm/pipeline`. It loads the lead's detail; a late reply for an earlier lead is dropped. Saves show the detail the
// server returns, patch the board's card and refresh the page.

const statusField = fieldOf('leads', 'status')!;
type Tab = 'pitch' | 'findings' | 'messages' | 'details';
type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; detail: RecordDetail };

/** What a saved detail changes on the lead's card. */
export function cardPatch(d: RecordDetail): Partial<PipeCard> {
  const data = d.record.data;
  return { status: String(data.status ?? 'New'), tags: String(data.tags ?? ''), updatedAt: d.record.updatedAt };
}

const BASICS = ['email', 'phone', 'website', 'bestChannel'] as const;

export function LeadSheet({
  id,
  name,
  waReady,
  onClose,
  onChange,
}: {
  id: number;
  /** The card's name, for the title until the lead has loaded. */
  name: string;
  waReady: boolean;
  onClose(): void;
  onChange(id: number, patch: Partial<PipeCard>): void;
}) {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [tab, setTab] = useState<Tab>('pitch');
  const [latest] = useState(createLatest);

  /** Fetches the lead; only the newest request's reply counts. `quiet` keeps what shows meanwhile (no skeleton). */
  const fetchLead = useCallback(
    async (quiet: boolean) => {
      const ticket = latest.next();
      if (!quiet) setLoad({ state: 'loading' });
      const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}`);
      if (!latest.isLatest(ticket)) return;
      if (res.ok && res.data) setLoad({ state: 'ready', detail: res.data });
      else if (!quiet) setLoad({ state: 'error' });
    },
    [id, latest],
  );

  useEffect(() => {
    void fetchLead(false);
    // Closing the sheet drops any reply still on its way.
    return () => void latest.next();
  }, [fetchLead, latest]);

  /** After a send or a new message: fetch again without the skeleton, then refresh the page's cards. */
  const reload = () => {
    void fetchLead(true);
    router.refresh();
  };

  /** A save that came back as the lead's detail. */
  const saved = (d: RecordDetail) => {
    latest.next();
    setLoad({ state: 'ready', detail: d });
    onChange(id, cardPatch(d));
    router.refresh();
  };

  const save = async (data: Record<string, unknown>): Promise<boolean> => {
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}`, { method: 'PATCH', json: { data } });
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't save"));
      return false;
    }
    saved(res.data);
    return true;
  };

  const detail = load.state === 'ready' ? load.detail : null;
  const lead = detail?.record;
  const findings = detail?.notes.filter((n) => n.kind === 'finding').length ?? 0;
  const messages = detail?.related.filter((r) => r.module === 'messages').length ?? 0;
  const place = lead
    ? [lead.data.industry, [lead.data.city, lead.data.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
    : '';
  const sub = lead && detail ? subtitle(lead, detail.labels) : '';

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        aria-describedby={undefined}
        className="sm:w-[600px] sm:max-w-none inset-5 start-auto h-auto rounded-lg p-0 max-sm:inset-0 max-sm:w-full max-sm:rounded-none [&_[data-slot=sheet-close]]:top-4.5 [&_[data-slot=sheet-close]]:end-5"
        onOpenAutoFocus={(e) => {
          // Focus stays inside the sheet without picking a button to ring.
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
        }}
        onInteractOutside={(e) => {
          // A toast's close button is no reason to leave.
          if (e.target instanceof Element && e.target.closest('[data-sonner-toaster]')) e.preventDefault();
        }}
      >
        <SheetHeader className="flex-row items-center justify-between gap-3 border-b py-3.5 ps-5 pe-14 border-border space-y-0">
          <SheetTitle className="min-w-0 truncate text-sm">{lead?.name || name || 'Lead'}</SheetTitle>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/crm/leads/${id}`}>Open</Link>
            </Button>
            <Button mode="icon" variant="ghost" size="sm" asChild>
              <a href={`/crm/leads/${id}`} target="_blank" rel="noopener noreferrer" title="Open in new tab" aria-label="Open in new tab">
                <ExternalLink />
              </a>
            </Button>
          </div>
        </SheetHeader>
        <SheetBody className="p-0 grow min-h-0">
          <ScrollArea className="h-full">
            <div className="px-5 py-4">
              {load.state === 'loading' ? (
                <div className="space-y-4" aria-busy="true" data-testid="lead-skeleton">
                  <Skeleton className="h-5 w-3/5" />
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-8 w-32" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-40 w-full" />
                </div>
              ) : null}
              {load.state === 'error' ? <p className="text-sm text-muted-foreground">This lead couldn&apos;t be loaded.</p> : null}
              {detail && lead ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
                    {place ? <p className="text-sm text-muted-foreground">{place}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <QuickMenu
                      record={lead.data.status ? lead : { ...lead, data: { ...lead.data, status: 'New' } }}
                      field={statusField}
                      onSaved={saved}
                    />
                    {lead.data.googleRating != null ? (
                      <RatingLink rating={Number(lead.data.googleRating)} reviews={lead.data.googleReviews} href={lead.data.google} />
                    ) : null}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm max-sm:grid-cols-1">
                    {BASICS.filter((k) => lead.data[k] != null && lead.data[k] !== '').map((k) => (
                      <div key={k} className="flex min-w-0 flex-col">
                        <dt className="text-xs text-muted-foreground">{fieldOf('leads', k)?.label}</dt>
                        <dd className="min-w-0 truncate">
                          <FieldValue field={fieldOf('leads', k)} value={lead.data[k]} labels={detail.labels} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <ChannelIcons data={lead.data} links />

                  <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="text-sm">
                    <TabsList variant="line" aria-label="Lead" className="gap-6 bg-transparent [&_button]:border-b [&_button]:text-secondary-foreground">
                      <TabsTrigger value="pitch">Pitch</TabsTrigger>
                      <TabsTrigger value="findings">
                        Findings
                        {findings ? (
                          <Badge variant="primary" size="xs">
                            {findings}
                          </Badge>
                        ) : null}
                      </TabsTrigger>
                      <TabsTrigger value="messages">
                        Messages
                        {messages ? (
                          <Badge variant="primary" size="xs">
                            {messages}
                          </Badge>
                        ) : null}
                      </TabsTrigger>
                      <TabsTrigger value="details">Details</TabsTrigger>
                    </TabsList>
                    <TabsContent value="pitch">
                      <LeadPitch key={lead.id} detail={detail} waReady={waReady} reload={reload} />
                    </TabsContent>
                    <TabsContent value="findings">
                      <LeadFindings detail={detail} />
                    </TabsContent>
                    <TabsContent value="messages">
                      <LeadMessages detail={detail} />
                    </TabsContent>
                    <TabsContent value="details">
                      <LeadDetails detail={detail} onSave={(data) => save(data)} />
                    </TabsContent>
                  </Tabs>
                </div>
              ) : null}
            </div>
          </ScrollArea>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

/** "★ 4.5 (120)": a link to the lead's Google Maps page when it has one, else plain text. */
function RatingLink({ rating, reviews, href }: { rating: number; reviews: unknown; href: unknown }) {
  const text = (
    <>
      <Star className="size-3.5 fill-current" />
      {rating.toFixed(1)}
      {reviews != null && reviews !== '' ? ` (${String(reviews)})` : ''}
    </>
  );
  const className = 'inline-flex items-center gap-1 text-sm text-muted-foreground';
  return href ? (
    <a href={String(href)} target="_blank" rel="noopener noreferrer" title="Google Maps" className={`${className} hover:text-primary`}>
      {text}
    </a>
  ) : (
    <span className={className}>{text}</span>
  );
}
