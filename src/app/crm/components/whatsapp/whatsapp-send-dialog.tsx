// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleAlert, LoaderCircle, Paperclip, Plus } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFileUpload, type FileWithPreview } from '@/hooks/use-file-upload';
import { toAbsoluteUrl } from '@/lib/helpers';
import type { RecordDetail } from '@/lib/crmTypes';
import type { Compose, LastSend, PickFile } from '@/lib/whatsapp/send';
import { errorList, errorText, jsonFetch } from '@/app/crm/lib/api';
import { FILE_ICONS, fileKind, fileMeta, oversize } from '@/app/crm/lib/files';
import { createLatest } from '@/app/crm/lib/latest';
import { fmtDay, fmtTime } from '@/app/crm/lib/time';
import { canSend, checkReply, sendLabel, type NumState } from '@/app/crm/lib/whatsapp';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';

// The WhatsApp send dialog (checklist E10). It only prepares a send: the owner presses Send, and the server decides.
// The server's guards stay the last word; canSend() keeps the button off while the client already knows better.

const MAX_FILES = 5;
type Num = NumState;
type Pick = { from: 'record' | 'library'; id: number };
const keyOf = (f: Pick) => `${f.from}:${f.id}`;

/** The dialog's own request: unlike jsonFetch it keeps the body of a refusal, which carries `repeat`. */
async function post<T>(url: string, json: unknown): Promise<{ ok: boolean; status: number; body: (T & { errors?: unknown }) | null }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) });
    const body = (await res.json().catch(() => null)) as (T & { errors?: unknown }) | null;
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

function FileChoice({ file, checked, onChange }: { file: PickFile; checked: boolean; onChange(on: boolean): void }) {
  const kind = fileKind({ kind: 'file', name: file.name, mime: file.mime });
  const meta = [file.where, fileMeta({ kind: 'file', size: file.size })].filter(Boolean).join(' · ');
  return (
    <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} aria-label={file.name} />
      {kind === 'link' ? null : <img src={toAbsoluteUrl(FILE_ICONS[kind])} alt="" className="size-5 shrink-0" />}
      <span className="min-w-0 grow">
        <span className="block truncate text-sm text-mono" title={file.name}>
          {file.name}
        </span>
        {meta ? <span className="block truncate text-xs text-muted-foreground">{meta}</span> : null}
      </span>
    </label>
  );
}

function SendBody({
  messageId,
  onClose,
  onSent,
  onEdit,
  sendingRef,
}: {
  messageId: number;
  onClose(): void;
  onSent(detail?: RecordDetail): void;
  onEdit?(): void;
  /** Tells the dialog a send is under way, so Escape and outside clicks don't close it. */
  sendingRef: { current: boolean };
}) {
  const zone = useTimeZone();
  const toId = useId();
  const [data, setData] = useState<Compose | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Date.now() when the compose reply arrived, never read while rendering.
  const [loadedAt, setLoadedAt] = useState(0);
  const [to, setTo] = useState('');
  const [num, setNum] = useState<Num | null>(null);
  const [checking, setChecking] = useState(false);
  const [picked, setPicked] = useState<Pick[]>([]);
  const [wait, setWait] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(createLatest());
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (typing.current) clearTimeout(typing.current);
    };
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await jsonFetch<Compose>(`/api/whatsapp/compose?messageId=${messageId}`);
      if (!live) return;
      if (!res.ok || !res.data) {
        setLoadError(errorText(res.errors, `Couldn't load WhatsApp (${res.status})`));
        return;
      }
      setData(res.data);
      setLoadedAt(Date.now());
      setTo(res.data.to);
      setNum({ number: res.data.number, check: res.data.check, last: res.data.last });
      setWait(res.data.link.waitSeconds);
    })();
    return () => {
      live = false;
    };
  }, [messageId]);

  // The countdown after "Wait N s": one tick a second.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const runCheck = async (typed: string) => {
    const ticket = latest.current.next();
    const res = await post<Num>('/api/whatsapp/check', { messageId, to: typed });
    if (!mounted.current || !latest.current.isLatest(ticket)) return;
    setChecking(false);
    setNum(checkReply(res));
  };

  const onType = (value: string) => {
    setTo(value);
    setError(null);
    setChecking(true);
    // A reply still on its way for an earlier key is out of date now.
    latest.current.next();
    if (typing.current) clearTimeout(typing.current);
    typing.current = setTimeout(() => void runCheck(value), 700);
  };

  /** The files, link and wait from the server now; the number the owner typed stays. */
  const reload = async (): Promise<Compose | null> => {
    const res = await jsonFetch<Compose>(`/api/whatsapp/compose?messageId=${messageId}`);
    if (!mounted.current || !res.ok || !res.data) return null;
    const fresh = res.data;
    setData((d) => (d ? { ...d, files: fresh.files, link: fresh.link, blocked: fresh.blocked } : fresh));
    return fresh;
  };

  const known = useMemo(() => new Set([...(data?.files.lead ?? []), ...(data?.files.library ?? [])].map(keyOf)), [data]);

  /** After an upload: reload the files and tick the new ones, five at most. */
  const afterUpload = async () => {
    const before = known;
    const fresh = await reload();
    if (!fresh) return;
    const added = [...fresh.files.lead, ...fresh.files.library].filter((f) => !before.has(keyOf(f)));
    if (added.length) setPicked((p) => [...p, ...added.map(({ from, id }) => ({ from, id }))].slice(0, MAX_FILES));
  };

  const upload = async (url: string, added: FileWithPreview[], clear: () => void) => {
    const files = added.map((a) => a.file).filter((f): f is File => f instanceof File);
    const { ok, message } = oversize(files);
    if (message) notify.error(message);
    if (!ok.length || busy.current) {
      // The hook adds the batch to its state after onFilesAdded returns, so a synchronous clear would be overwritten.
      setTimeout(clear, 0);
      return;
    }
    busy.current = true;
    setUploading(true);
    const form = new FormData();
    for (const f of ok) form.append('file', f, f.name);
    const res = await jsonFetch(url, { method: 'POST', body: form });
    if (!res.ok) notify.error(errorList(res.errors) || "Couldn't upload the files");
    await afterUpload();
    busy.current = false;
    if (mounted.current) setUploading(false);
    clear();
  };

  const aboutId = data?.about?.id ?? null;
  const [, lead] = useFileUpload({
    multiple: true,
    onFilesAdded: (files) => aboutId && void upload(`/api/crm/records/${aboutId}/files`, files, () => lead.clearFiles()),
  });
  const [, lib] = useFileUpload({
    multiple: true,
    onFilesAdded: (files) => void upload('/api/whatsapp/library', files, () => lib.clearFiles()),
  });

  const toggle = (f: PickFile, on: boolean) => {
    if (!on) {
      setPicked((p) => p.filter((x) => keyOf(x) !== keyOf(f)));
      return;
    }
    if (picked.length >= MAX_FILES) {
      notify.error(`Up to ${MAX_FILES} files in one message`);
      return;
    }
    setPicked((p) => [...p, { from: f.from, id: f.id }]);
  };

  const body = data?.message.body ?? '';
  const number = num?.number;
  const numberOk = !!number && !('error' in number);
  const linked = data?.link.state === 'open';
  const check = num?.check ?? null;
  const offWhatsApp = !!check && 'exists' in check && !check.exists;
  const last = num?.last ?? null;
  const state = {
    loaded: !!data,
    blocked: data?.blocked ?? null,
    linked,
    numberOk,
    offWhatsApp,
    checking,
    hasText: body.trim() !== '',
    files: picked.length,
    wait,
    uploading,
    sending,
    repeat: !!last,
  };

  const send = async () => {
    if (!canSend(state) || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    const res = await post<{ sent: string[]; failed: string | null; detail?: RecordDetail; repeat?: LastSend }>('/api/whatsapp/send', {
      messageId,
      to: to.trim(),
      files: picked,
      repeatOk: !!last,
    });
    sendingRef.current = false;
    if (!mounted.current) return;
    setSending(false);
    if (res.ok && res.body) {
      if (res.body.failed) notify.error(`Sent, but ${res.body.failed}`);
      else notify.success('Sent on WhatsApp');
      onClose();
      onSent(res.body.detail);
      return;
    }
    const message = errorText(res.body?.errors, `Couldn't send (${res.status})`);
    setError(message);
    const again = res.body?.repeat;
    if (again) setNum((n) => (n ? { ...n, last: again } : n));
    const secs = /^Wait (\d+) s/.exec(message);
    if (secs) setWait(Number(secs[1]));
  };

  const about = data?.about;
  const leadTitle = !about ? 'This message' : about.module === 'leads' ? 'This lead' : 'This record';
  const leadEmpty = !about ? 'Relate the message to a lead to pick its files' : 'No files on it or its offerings yet';
  const shown = (when: number) => `${fmtDay(when, zone, loadedAt)}, ${fmtTime(when, zone)}`;

  // "Checking…" while a check runs, else the number's error, else the number as the server read it (international
  // format, the country code it inferred included) with the check's status beside it.
  const statusText = !check ? '' : 'error' in check ? `Couldn't check: ${check.error}` : check.exists ? 'On WhatsApp' : 'Not on WhatsApp';
  const numberText = !number
    ? ''
    : checking
      ? 'Checking…'
      : 'error' in number
        ? number.error
        : [number.display, linked ? statusText : ''].filter(Boolean).join(' · ');
  const numberBad = !checking && !!number && ('error' in number || offWhatsApp || (!!check && 'error' in check));

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-start">Send on WhatsApp</DialogTitle>
      </DialogHeader>
      <div className="min-h-0 grow space-y-4 overflow-y-auto">
        {loadError ? (
          <Alert variant="destructive" appearance="light" size="sm">
            <AlertIcon>
              <CircleAlert />
            </AlertIcon>
            <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{loadError}</AlertTitle>
          </Alert>
        ) : !data ? (
          <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>
        ) : (
          <>
            {data.blocked || !linked ? (
              <Alert variant={data.blocked ? 'destructive' : 'warning'} appearance="light" size="sm">
                <AlertIcon>
                  <CircleAlert />
                </AlertIcon>
                <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">
                  {data.blocked ??
                    (data.link.state === 'unreachable' ? (
                      `Can't reach WhatsApp: ${data.link.error ?? 'no answer'}`
                    ) : (
                      <>
                        WhatsApp isn&apos;t linked. Link a number in{' '}
                        <Link href="/crm/settings/connect" className="underline">
                          Settings, Connect
                        </Link>
                        .
                      </>
                    ))}
                </AlertTitle>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor={toId}>To</Label>
              <Input
                id={toId}
                value={to}
                onChange={(e) => onType(e.target.value)}
                inputMode="tel"
                autoComplete="off"
                disabled={sending}
              />
              {numberText ? (
                <div className="text-xs [overflow-wrap:anywhere]" style={{ color: numberBad ? 'var(--bad)' : undefined }}>
                  <span className={numberBad ? undefined : 'text-muted-foreground'}>{numberText}</span>
                </div>
              ) : null}
            </div>

            {last ? (
              <Alert variant="warning" appearance="light" size="sm">
                <AlertIcon>
                  <CircleAlert />
                </AlertIcon>
                <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">
                  Already messaged on WhatsApp from the CRM on {shown(last.at)}
                  {last.status === 'unconfirmed' ? " (WhatsApp didn't confirm that one)" : ''}:{' '}
                  {last.replied ? 'they replied' : 'no reply yet'}. Send this one too?
                </AlertTitle>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Message</Label>
                {onEdit ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={sending}
                    onClick={() => {
                      onClose();
                      onEdit();
                    }}
                  >
                    Edit
                  </Button>
                ) : null}
              </div>
              <div className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-secondary-foreground [overflow-wrap:anywhere]">
                {body.trim() ? body : <span className="text-muted-foreground">No text: only the files go.</span>}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Files</Label>
                <span className="text-xs text-muted-foreground">{picked.length ? `${picked.length} of ${MAX_FILES}` : `up to ${MAX_FILES}`}</span>
              </div>

              <div className="rounded-md border border-border">
                <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
                  <span className="text-xs font-medium text-secondary-foreground">{leadTitle}</span>
                  {about ? (
                    <>
                      <input {...lead.getInputProps()} className="sr-only" aria-label="Choose files for the record" tabIndex={-1} />
                      <Button size="sm" variant="ghost" onClick={lead.openFileDialog} disabled={uploading}>
                        {uploading ? <LoaderCircle className="animate-spin" /> : <Paperclip />}
                        Upload
                      </Button>
                    </>
                  ) : null}
                </div>
                {data.files.lead.length ? (
                  <div className="divide-y divide-border">
                    {data.files.lead.map((f) => (
                      <FileChoice key={keyOf(f)} file={f} checked={picked.some((p) => keyOf(p) === keyOf(f))} onChange={(on) => toggle(f, on)} />
                    ))}
                  </div>
                ) : (
                  <div className="px-3 py-3 text-xs text-muted-foreground">{leadEmpty}</div>
                )}
              </div>

              <div className="rounded-md border border-border">
                <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
                  <span className="text-xs font-medium text-secondary-foreground">Library</span>
                  <input {...lib.getInputProps()} className="sr-only" aria-label="Choose files for the library" tabIndex={-1} />
                  <Button size="sm" variant="ghost" onClick={lib.openFileDialog} disabled={uploading}>
                    <Plus />
                    Add
                  </Button>
                </div>
                {data.files.library.length ? (
                  <div className="divide-y divide-border">
                    {data.files.library.map((f) => (
                      <FileChoice key={keyOf(f)} file={f} checked={picked.some((p) => keyOf(p) === keyOf(f))} onChange={(on) => toggle(f, on)} />
                    ))}
                  </div>
                ) : (
                  <div className="px-3 py-3 text-xs text-muted-foreground">Company profile, portfolio video: files you send to many leads</div>
                )}
              </div>
            </div>

            {error ? (
              <Alert variant="destructive" appearance="light" size="sm">
                <AlertIcon>
                  <CircleAlert />
                </AlertIcon>
                <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{error}</AlertTitle>
              </Alert>
            ) : null}
          </>
        )}
      </div>
      <DialogFooter className="items-center sm:justify-between sm:space-x-0">
        <span className="text-xs text-muted-foreground max-sm:mt-2 max-sm:text-center">
          {data ? `${data.link.sentToday} of ${data.link.limit} today` : ''}
        </span>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void send()} disabled={!canSend(state)}>
            {sendLabel(state)}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export function WhatsAppSendDialog({
  messageId,
  open,
  onOpenChange,
  onSent,
  onEdit,
}: {
  messageId: number;
  open: boolean;
  onOpenChange(open: boolean): void;
  /** After a send went: the message's detail the server returned. */
  onSent(detail?: RecordDetail): void;
  /** The message page's "Edit": the dialog closes first, then this runs. */
  onEdit?(): void;
}) {
  const sendingRef = useRef(false);
  return (
    <Dialog open={open} onOpenChange={(o) => (o || !sendingRef.current) && onOpenChange(o)}>
      <DialogContent
        className="max-h-dvh max-w-[560px] gap-0 overflow-hidden rounded-lg max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
        aria-describedby={undefined}
        showCloseButton={false}
      >
        <SendBody
          messageId={messageId}
          onClose={() => onOpenChange(false)}
          onSent={onSent}
          onEdit={onEdit}
          sendingRef={sendingRef}
        />
      </DialogContent>
    </Dialog>
  );
}
