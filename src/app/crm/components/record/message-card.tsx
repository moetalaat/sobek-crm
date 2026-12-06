// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, MessageCircle, SquarePen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from '@/components/ui/card';
import type { RecordDetail } from '@/lib/crmTypes';
import { copyText } from '@/lib/copyText';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { fmtDay, fmtTime } from '@/app/crm/lib/time';
import { markSentPatch, waStateText } from '@/app/crm/lib/whatsapp';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { useRecordSheet } from '@/app/crm/components/sheet/record-sheet-provider';
import { WhatsAppSendDialog } from '@/app/crm/components/whatsapp/whatsapp-send-dialog';

// C app/crm/company/company-records-overview*.tsx's card, for a message (checklist C13): the subject, who it goes to,
// the WhatsApp line and the body, with the owner's own buttons. Nothing here sends on its own: "Mark sent" records
// that the owner sent it, and "Send on WhatsApp" opens the dialog where the owner presses Send.

export function MessageCard({
  detail,
  waReady,
  now,
  onChange,
}: {
  detail: RecordDetail;
  /** WhatsApp is set up (the page asks the server). */
  waReady: boolean;
  /** The server's clock when it rendered the page. */
  now: number;
  /** The detail after a change. */
  onChange(d?: RecordDetail): void;
}) {
  const zone = useTimeZone();
  const sheet = useRecordSheet();
  const { record, labels, whatsapp } = detail;
  const { data } = record;
  const subject = String(data.subject ?? '').trim();
  const to = String(data.to ?? '').trim();
  const body = String(data.body ?? '');
  const channel = data.channel ? String(data.channel) : '';
  const status = data.status ? String(data.status) : '';
  const open = !status || status === 'Draft' || status === 'Ready';
  const showWa = waReady && channel === 'WhatsApp' && open;

  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [marking, setMarking] = useState(false);
  const marked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = async () => {
    if (!(await copyText(body))) {
      notify.error("Couldn't copy the message");
      return;
    }
    notify.success('Message copied');
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  const markSent = async () => {
    if (marked.current) return;
    marked.current = true;
    setMarking(true);
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${record.id}`, {
      method: 'PATCH',
      json: markSentPatch(new Date()),
    });
    marked.current = false;
    setMarking(false);
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't mark it sent"));
      return;
    }
    onChange(res.data);
    notify.success('Marked as sent');
  };

  const mail =
    channel === 'Email' && to ? `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;
  const stamp = whatsapp ? whatsapp.updatedAt ?? whatsapp.at : 0;
  const bad = whatsapp && !whatsapp.replied && (whatsapp.status === 'error' || whatsapp.status === 'unconfirmed');

  return (
    <Card className="shadow-none">
      <CardHeader className="min-h-12">
        <CardHeading>
          <CardTitle>Message</CardTitle>
        </CardHeading>
        <CardToolbar>
          <Button size="sm" variant="outline" onClick={() => sheet.openEdit(record, labels)}>
            <SquarePen />
            Edit
          </Button>
          <Button size="sm" variant="outline" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </CardToolbar>
      </CardHeader>
      <CardContent className="space-y-3 p-3.5">
        <div className="space-y-1">
          <div className="text-sm font-medium text-mono [overflow-wrap:anywhere]">{subject || 'No subject'}</div>
          {to ? <div className="text-xs text-muted-foreground [overflow-wrap:anywhere]">To {to}</div> : null}
          {whatsapp ? (
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              <MessageCircle className="size-3.5 shrink-0" />
              <span>WhatsApp to {whatsapp.to}</span>
              <span className="font-medium" style={bad ? { color: 'var(--bad)' } : undefined}>
                {waStateText(whatsapp)}
              </span>
              <span>
                {fmtDay(stamp, zone, now)}, {fmtTime(stamp, zone)}
              </span>
              {whatsapp.error ? (
                <span className="[overflow-wrap:anywhere]" style={{ color: 'var(--bad)' }}>
                  {whatsapp.error}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="max-h-96 overflow-auto whitespace-pre-wrap text-sm text-secondary-foreground [overflow-wrap:anywhere]">
          {body.trim() ? body : <span className="text-muted-foreground">Empty</span>}
        </div>
        {mail || showWa || open ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {mail ? (
              <Button size="sm" variant="outline" asChild>
                <a href={mail}>
                  <Mail />
                  Open in mail
                </a>
              </Button>
            ) : null}
            {showWa ? (
              <Button size="sm" variant="primary" onClick={() => setDialog(true)}>
                <ExternalLink />
                Send on WhatsApp
              </Button>
            ) : null}
            {open ? (
              <Button size="sm" variant={showWa ? 'outline' : 'primary'} onClick={() => void markSent()} disabled={marking}>
                <Check />
                Mark sent
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
      {showWa ? (
        <WhatsAppSendDialog
          messageId={record.id}
          open={dialog}
          onOpenChange={setDialog}
          onSent={onChange}
          onEdit={() => sheet.openEdit(record, labels)}
        />
      ) : null}
    </Card>
  );
}
