// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link2Off, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ProviderMark } from '@/app/crm/components/chat/provider-menu';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { WhatsAppLibrary } from '@/app/crm/components/settings/whatsapp-library';
import { errorList, jsonFetch } from '@/app/crm/lib/api';
import { createLatest } from '@/app/crm/lib/latest';
import type { WaOverview } from '@/lib/whatsapp/status';

// Settings, Connect: the linked WhatsApp number (checklist E4) and, under it, the library of files (E5). The link and
// the sends run on Evolution API next to the CRM.

/** "ABCD1234" as WhatsApp shows it: "ABCD-1234". */
const pairingText = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

export function WhatsAppCard() {
  const [o, setO] = useState<WaOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [withCode, setWithCode] = useState(false);
  const [phone, setPhone] = useState('');
  const { confirm, dialog } = useConfirm();
  // One ticket for the reads (the first and the poll's) and the actions: a read writes only when nothing newer was sent
  // or answered after it went out, so a stale poll can't undo an action.
  const latest = useRef(createLatest());

  const load = useCallback(async () => {
    const n = latest.current.next();
    const res = await jsonFetch<WaOverview>('/api/whatsapp');
    if (!latest.current.isLatest(n)) return;
    if (res.ok && res.data) {
      setO(res.data);
      setErr(null);
    } else setErr(errorList(res.errors) || "Couldn't load WhatsApp");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // While linking, WhatsApp shows a new code every 20 seconds or so, and the phone may finish any moment.
  const connecting = o?.state === 'connecting';
  useEffect(() => {
    if (!connecting) return;
    const t = setInterval(() => !document.hidden && void load(), 3000);
    return () => clearInterval(t);
  }, [connecting, load]);

  const act = async (url: string, body?: unknown) => {
    setBusy(true);
    setErr(null);
    const res = await jsonFetch<WaOverview>(url, { method: 'POST', json: body ?? {} });
    latest.current.next();
    setBusy(false);
    if (res.ok && res.data) setO(res.data);
    else setErr(errorList(res.errors) || 'Something went wrong');
    return res.ok;
  };

  async function unlink() {
    if (!(await confirm({ title: `Unlink ${o?.number ?? 'WhatsApp'}?`, action: 'Unlink', destructive: true }))) return;
    if (await act('/api/whatsapp/logout')) notify.success('WhatsApp unlinked');
  }

  const state = o?.state;
  const dot = state === 'open' ? 'bg-green-500' : state === 'unreachable' || o?.problem ? 'bg-yellow-500' : 'bg-muted-foreground/40';
  const label = !o
    ? err
      ? ''
      : 'Loading…'
    : !o.configured
      ? 'Not set up'
      : state === 'open'
        ? 'Linked'
        : state === 'connecting'
          ? 'Linking'
          : state === 'unreachable'
            ? "Can't reach it"
            : 'Not linked';
  const qr = o?.qr;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="inline-flex items-center gap-2">
            <ProviderMark provider={{ mark: '/media/brand-logos/whatsapp.svg', mono: true }} className="size-4" />
            WhatsApp
          </CardTitle>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground" data-wa-state={state ?? (err ? 'error' : 'loading')}>
            {o?.configured ? <span className={`size-2 rounded-full ${dot}`} /> : null}
            {label}
          </span>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!o ? (
            err ? (
              <p className="text-destructive">{err}</p>
            ) : (
              <p className="text-muted-foreground">Loading…</p>
            )
          ) : !o.configured ? (
            <p>
              Send WhatsApp messages, with photos, videos and documents, from a message's page. It runs on Evolution API
              (v2.3.x) next to the CRM: add{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">{o.missing.join(', ')}</code> to .env (see the README).
            </p>
          ) : state === 'unreachable' ? (
            <>
              <p className="text-destructive">Can't reach Evolution API: {o.error}</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </>
          ) : state === 'open' ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-medium">{o.number ?? 'Linked'}</span>
                {o.name ? <span className="text-muted-foreground">{o.name}</span> : null}
                <span className="ms-auto text-muted-foreground">
                  {o.sentToday} of {o.limit} sent today
                </span>
              </div>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void unlink()}>
                <Link2Off />
                Unlink
              </Button>
            </>
          ) : state === 'connecting' ? (
            <>
              {qr?.pairingCode ? (
                <div className="flex flex-wrap items-start gap-5">
                  <div aria-label="Pairing code" className="rounded-md border border-border px-4 py-3 font-mono text-2xl tracking-widest">
                    {pairingText(qr.pairingCode)}
                  </div>
                  <ol className="min-w-0 grow list-decimal space-y-1 ps-5">
                    <li>On the phone, open WhatsApp, then Settings, Linked devices.</li>
                    <li>Link a device, then Link with phone number instead.</li>
                    <li>Type this code. It changes every so often; type the one showing.</li>
                  </ol>
                </div>
              ) : qr?.base64 ? (
                <div className="flex flex-wrap items-start gap-5">
                  <img
                    src={qr.base64}
                    alt="QR code to link WhatsApp"
                    width={220}
                    height={220}
                    className="size-55 rounded-md border border-border bg-white p-2"
                  />
                  <ol className="min-w-0 grow list-decimal space-y-1 ps-5">
                    <li>On the phone, open WhatsApp, then Settings, Linked devices.</li>
                    <li>Link a device, and point the camera at this code.</li>
                    <li>It changes every 20 seconds or so; scan the one showing.</li>
                  </ol>
                </div>
              ) : (
                <p className="text-muted-foreground">Waiting for a code from WhatsApp…</p>
              )}
              <div className="flex flex-wrap gap-2">
                {!qr ? (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void act('/api/whatsapp/connect')}>
                    Show the code
                  </Button>
                ) : qr.pairingCode ? (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void act('/api/whatsapp/connect')}>
                    <QrCode />
                    Show a QR code instead
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void act('/api/whatsapp/logout')}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              {o.problem ? (
                <p className="text-destructive">
                  {o.number ? `${o.number}: ` : ''}
                  {o.problem}
                </p>
              ) : null}
              <p>Link the number you send from, the way WhatsApp Web links: scan a QR code with the phone, or type a code on it.</p>
              {withCode ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="The phone's number, with + and the country code"
                    inputMode="tel"
                    aria-label="The phone's number"
                    className="min-w-0 basis-72 grow"
                    autoFocus
                  />
                  <Button
                    size="sm"
                    disabled={busy || !phone.trim()}
                    onClick={() => void act('/api/whatsapp/connect', { number: phone }).then((ok) => ok && setWithCode(false))}
                  >
                    Get a code
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setWithCode(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void act('/api/whatsapp/connect')}>
                    <QrCode />
                    Link with a QR code
                  </Button>
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => setWithCode(true)}>
                    Use a code instead
                  </Button>
                </div>
              )}
            </>
          )}
          {o && err ? <p className="text-destructive">{err}</p> : null}
          {o?.configured ? (
            <>
              <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
                <li>
                  Use a separate WhatsApp Business number for outreach. WhatsApp bans numbers that message many people who haven't
                  saved them, and the link can read every chat on the number.
                </li>
                <li>
                  Messages go one at a time from a message's page, at least 20 seconds apart, up to {o.limit} a day. Replies from
                  leads come back as notes.
                </li>
              </ul>
              <p className="text-xs text-muted-foreground">
                WhatsApp link by{' '}
                <a
                  className="underline"
                  href="https://github.com/evolution-foundation/evolution-api"
                  target="_blank"
                  rel="noreferrer"
                >
                  Evolution API
                </a>{' '}
                (Apache 2.0).
              </p>
            </>
          ) : null}
        </CardContent>
        {dialog}
      </Card>
      {o?.configured ? <WhatsAppLibrary files={o.library} onChange={load} /> : null}
    </>
  );
}
