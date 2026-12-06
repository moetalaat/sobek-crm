// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Copy, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { copyText } from '@/lib/copyText';
import type { RecordDetail } from '@/lib/crmTypes';
import { toAbsoluteUrl } from '@/lib/helpers';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { composePrefill } from '@/app/crm/lib/compose';
import { pitchMessages } from '@/app/crm/lib/pipeline';
import { identityName } from '@/app/crm/lib/record';
import { markSentPatch } from '@/app/crm/lib/whatsapp';
import { notify } from '@/app/crm/components/common/notify';
import { aboutLabels } from '@/app/crm/components/record/add-activity-menu';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { WhatsAppSendDialog } from '@/app/crm/components/whatsapp/whatsapp-send-dialog';

// The lead sheet's Pitch tab (checklist D3): the message to send, with Copy, Edit, WhatsApp and Mark sent (the
// owner's own buttons; nothing is sent from here), then the offerings the pitch rests on.

const TO_SEND = ['Draft', 'Ready'];

export function LeadPitch({ detail, waReady, reload }: { detail: RecordDetail; waReady: boolean; reload(): void }) {
  const sheet = useRecordSheet();
  const lead = detail.record;
  const list = pitchMessages(detail.related.filter((r) => r.module === 'messages'));
  // The sheet keys this tab by the lead, so the stepper starts at the first message for each lead.
  const [index, setIndex] = useState(0);
  const [wa, setWa] = useState(false);
  // Set from the click until the save is over, so a double click marks it once.
  const busy = useRef(false);
  const i = Math.min(index, Math.max(list.length - 1, 0));
  const m = list[i];
  const unsent = !!m && TO_SEND.includes(String(m.data.status));
  const viaWhatsApp = unsent && waReady && m.data.channel === 'WhatsApp';
  const offerings = detail.related.filter((r) => r.module === 'offerings');

  const copy = async () => {
    if (await copyText(String(m.data.body ?? ''))) notify.success('Message copied');
    else notify.error('Could not copy');
  };

  const markSent = async () => {
    if (busy.current) return;
    busy.current = true;
    const res = await jsonFetch(`/api/crm/records/${m.id}`, { method: 'PATCH', json: markSentPatch(new Date()) });
    busy.current = false;
    if (!res.ok) {
      notify.error(errorText(res.errors, "Couldn't mark it sent"));
      return;
    }
    notify.success('Marked as sent');
    setIndex(0);
    reload();
  };

  return (
    <div className="space-y-6 py-2">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <h3 className="text-sm font-semibold">Message</h3>
          {list.length > 1 ? (
            <div className="flex items-center gap-1">
              <Button mode="icon" variant="ghost" size="sm" disabled={i === 0} onClick={() => setIndex(i - 1)} aria-label="Previous message">
                <ChevronLeft />
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">
                {i + 1} of {list.length}
              </span>
              <Button mode="icon" variant="ghost" size="sm" disabled={i >= list.length - 1} onClick={() => setIndex(i + 1)} aria-label="Next message">
                <ChevronRight />
              </Button>
            </div>
          ) : null}
        </div>
        {m ? (
          <Card className="shadow-none">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <Link href={`/crm/messages/${m.id}`} className="min-w-0 truncate text-sm font-medium hover:text-primary">
                  {m.name || '—'}
                </Link>
                <span className="text-xs text-muted-foreground">{[m.data.channel, m.data.status].filter(Boolean).join(', ')}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{String(m.data.body ?? '')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void copy()}>
                  <Copy />
                  Copy
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/crm/messages/${m.id}`}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
                {unsent ? (
                  <div className="ms-auto flex items-center gap-2">
                    {viaWhatsApp ? (
                      <Button size="sm" onClick={() => setWa(true)}>
                        <img src={toAbsoluteUrl('/media/brand-logos/whatsapp.svg')} alt="" className="size-4" />
                        WhatsApp
                      </Button>
                    ) : null}
                    <Button variant={viaWhatsApp ? 'outline' : 'primary'} size="sm" onClick={() => void markSent()}>
                      Mark sent
                    </Button>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => sheet.openCompose(composePrefill(lead), aboutLabels(detail.labels, lead.id, identityName(lead), 'leads'), reload)}
          >
            <Plus />
            New message
          </Button>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <h3 className="text-sm font-semibold">Offerings</h3>
          <Button mode="icon" variant="ghost" size="sm" asChild>
            <Link
              href={`/crm/offerings/new?related=${lead.id}${lead.data.industry ? `&industry=${encodeURIComponent(String(lead.data.industry))}` : ''}`}
              title="New offering"
              aria-label="New offering"
            >
              <Plus />
            </Link>
          </Button>
        </div>
        {lead.data.offer ? <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{String(lead.data.offer)}</p> : null}
        {offerings.length || detail.files.length ? (
          <ul className="divide-y divide-border text-sm">
            {offerings.map((o) => (
              <li key={`offering-${o.id}`} className="flex items-center justify-between gap-3 py-2">
                {o.data.link ? (
                  <a href={String(o.data.link)} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:text-primary">
                    {String(o.data.type ?? o.name)}
                  </a>
                ) : (
                  <Link href={`/crm/offerings/${o.id}`} className="min-w-0 truncate hover:text-primary">
                    {String(o.data.type ?? o.name)}
                  </Link>
                )}
                <Link href={`/crm/offerings/${o.id}`} className="shrink-0 text-xs text-muted-foreground hover:text-primary">
                  {String(o.data.status ?? '')}
                </Link>
              </li>
            ))}
            {detail.files.map((f) => (
              <li key={`file-${f.id}`} className="flex items-center justify-between gap-3 py-2">
                {f.url ? (
                  <a href={f.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:text-primary">
                    {f.name}
                  </a>
                ) : (
                  <span className="min-w-0 truncate">{f.name}</span>
                )}
                <span className="shrink-0 text-xs text-muted-foreground">{f.kind === 'link' ? 'Link' : 'File'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No offering yet</p>
        )}
      </section>

      {wa && m ? (
        <WhatsAppSendDialog
          messageId={m.id}
          open
          onOpenChange={setWa}
          onSent={() => {
            setIndex(0);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}
