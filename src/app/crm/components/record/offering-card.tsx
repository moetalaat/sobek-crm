// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { Copy, Download, Link as LinkIcon, LoaderCircle, Paperclip, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useFileUpload, type FileWithPreview } from '@/hooks/use-file-upload';
import { toAbsoluteUrl } from '@/lib/helpers';
import { copyText } from '@/lib/copyText';
import { cn } from '@/lib/utils';
import type { CrmFile, RecordDetail } from '@/lib/crmTypes';
import { errorList, errorText, jsonFetch } from '@/app/crm/lib/api';
import { FILE_ICONS, fileKind, fileMeta, oversize } from '@/app/crm/lib/files';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';

// C app/crm/company/company-records-files.tsx: the file rows (checklist C11), with Metronic's useFileUpload for the
// chooser and the drop zone. The card holds the offer text (the Offering tab) and the attachments; an offering
// record's Files tab shows it as "Files" without the offer. Every upload reloads the detail afterwards, even after a
// 400, because the server keeps the files of a batch that fit when another one is too big.

/** Ctrl or Cmd with Enter. */
const isSave = (e: KeyboardEvent) => e.key === 'Enter' && (e.ctrlKey || e.metaKey);

/** One file or link row. Without onRemove (the message page's read-only offering) it has no remove button. */
export function FileRow({ file, onRemove }: { file: CrmFile; onRemove?(): void }) {
  const kind = fileKind(file);
  const href = `/api/crm/files/${file.id}`;
  const word = file.kind === 'link' ? 'link' : 'file';
  const meta = fileMeta(file);
  return (
    <div data-file-row className="flex items-center gap-3 px-3.5 py-2.5">
      {kind === 'link' ? (
        <LinkIcon className="size-6 shrink-0 text-muted-foreground" />
      ) : (
        <img src={toAbsoluteUrl(FILE_ICONS[kind])} alt="" className="size-6 shrink-0" />
      )}
      <div className="min-w-0 grow">
        <a
          href={file.kind === 'link' ? (file.url ?? href) : href}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate text-sm font-medium text-mono hover:text-primary"
          title={file.name}
        >
          {file.name}
        </a>
        {meta ? <div className="truncate text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      {file.kind === 'link' ? (
        <Button
          size="sm"
          variant="ghost"
          mode="icon"
          aria-label="Copy link"
          title="Copy link"
          onClick={async () => {
            if (await copyText(file.url ?? '')) notify.success('Link copied');
            else notify.error("Couldn't copy the link");
          }}
        >
          <Copy />
        </Button>
      ) : (
        <Button size="sm" variant="ghost" mode="icon" aria-label="Download" title="Download" asChild>
          <a href={`${href}?download`} download={file.name}>
            <Download />
          </a>
        </Button>
      )}
      {onRemove ? (
        <Button size="sm" variant="ghost" mode="icon" aria-label={`Remove ${word}`} title={`Remove ${word}`} onClick={onRemove}>
          <X />
        </Button>
      ) : null}
    </div>
  );
}

function OfferFields({ detail, onChange }: { detail: RecordDetail; onChange(d: RecordDetail): void }) {
  const { record } = detail;
  const stored = { offer: String(record.data.offer ?? ''), offerDetails: String(record.data.offerDetails ?? '') };
  // The last value sent per field, so a blur right after Ctrl+Enter, or while a save is in flight, doesn't send it twice.
  const sent = useRef<Record<string, string>>({});

  const save = async (field: 'offer' | 'offerDetails', el: HTMLInputElement | HTMLTextAreaElement) => {
    const value = el.value.trim();
    if (value === stored[field].trim() || sent.current[field] === value) return;
    sent.current[field] = value;
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${record.id}`, {
      method: 'PATCH',
      json: { data: { [field]: value || null } },
    });
    delete sent.current[field];
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't save the offering"));
      return;
    }
    onChange(res.data);
  };

  const keys = (field: 'offer' | 'offerDetails') => (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!isSave(e)) return;
    e.preventDefault();
    void save(field, e.currentTarget);
  };

  return (
    <div className="space-y-2 px-3.5 pt-3.5 pb-1">
      <Input
        key={`offer-${stored.offer}`}
        variant="sm"
        aria-label="Offer"
        placeholder="What are you offering?"
        defaultValue={stored.offer}
        onBlur={(e) => void save('offer', e.currentTarget)}
        onKeyDown={keys('offer')}
      />
      <Textarea
        key={`details-${stored.offerDetails}`}
        variant="sm"
        rows={4}
        aria-label="Details"
        placeholder="Details"
        defaultValue={stored.offerDetails}
        onBlur={(e) => void save('offerDetails', e.currentTarget)}
        onKeyDown={keys('offerDetails')}
      />
    </div>
  );
}

export function OfferingCard({
  detail,
  title,
  editOffer,
  onChange,
}: {
  detail: RecordDetail;
  title: 'Offering' | 'Files';
  editOffer: boolean;
  /** The detail after a change. */
  onChange(d: RecordDetail): void;
}) {
  const id = detail.record.id;
  const { confirm, dialog } = useConfirm();
  const [uploading, setUploading] = useState(false);
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [adding, setAdding] = useState(false);
  const busy = useRef(false);

  /** The detail the server holds now; a failed read leaves the screen as it is. */
  const reload = async () => {
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}`);
    if (res.ok && res.data) onChange(res.data);
  };

  const upload = async (added: FileWithPreview[]) => {
    const picked = added.map((a) => a.file).filter((f): f is File => f instanceof File);
    const { ok, message } = oversize(picked);
    if (message) notify.error(message);
    if (ok.length && busy.current) notify.error('Wait for the upload to finish');
    if (!ok.length || busy.current) {
      // The hook calls onFilesAdded first and adds the batch to its state after we return, so a synchronous clear
      // would be overwritten and the same file skipped as a duplicate next time. A timeout runs after that update.
      setTimeout(clearFiles, 0);
      return;
    }
    busy.current = true;
    setUploading(true);
    const form = new FormData();
    for (const f of ok) form.append('file', f, f.name);
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}/files`, { method: 'POST', body: form });
    if (!res.ok) notify.error(errorList(res.errors) || "Couldn't attach the files");
    await reload();
    busy.current = false;
    setUploading(false);
    clearFiles();
  };

  const [{ isDragging }, { openFileDialog, getInputProps, handleDragEnter, handleDragLeave, handleDragOver, handleDrop, clearFiles }] =
    useFileUpload({ multiple: true, onFilesAdded: (files) => void upload(files) });

  const closeLink = () => {
    setLinking(false);
    setUrl('');
    setLinkName('');
  };

  const addLink = async () => {
    if (!url.trim()) {
      closeLink();
      return;
    }
    if (adding) return;
    setAdding(true);
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${id}/files`, {
      method: 'POST',
      json: { url: url.trim(), name: linkName.trim() },
    });
    setAdding(false);
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't add the link"));
      return;
    }
    closeLink();
    onChange(res.data);
  };

  const remove = async (file: CrmFile) => {
    const word = file.kind === 'link' ? 'link' : 'file';
    const ok = await confirm({ title: `Remove ${word}`, description: file.name, action: `Remove ${word}`, destructive: true });
    if (!ok) return;
    const res = await jsonFetch(`/api/crm/files/${file.id}`, { method: 'DELETE' });
    if (!res.ok) {
      notify.error(errorText(res.errors, `Couldn't remove the ${word}`));
      return;
    }
    await reload();
  };

  const linkKeys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void addLink();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeLink();
    }
  };

  return (
    <Card
      data-offering-card
      className={cn('relative shadow-none', isDragging && 'border-primary border-dashed')}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <CardHeader className="min-h-12">
        <CardHeading>
          <CardTitle>{title}</CardTitle>
        </CardHeading>
        <CardToolbar>
          <input {...getInputProps()} className="sr-only" aria-label="Choose files" tabIndex={-1} />
          <Button size="sm" variant="outline" onClick={openFileDialog} disabled={uploading}>
            {uploading ? <LoaderCircle className="animate-spin" /> : <Paperclip />}
            Attach
          </Button>
          <Button size="sm" variant="outline" onClick={() => setLinking(true)} disabled={linking}>
            <LinkIcon />
            Link
          </Button>
        </CardToolbar>
      </CardHeader>
      {editOffer ? <OfferFields detail={detail} onChange={onChange} /> : null}
      <CardContent className="p-0">
        {linking ? (
          <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
            <Input
              variant="sm"
              className="min-w-0 flex-1 basis-48"
              aria-label="Link address"
              placeholder="https://"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={linkKeys}
              disabled={adding}
            />
            <Input
              variant="sm"
              className="min-w-0 flex-1 basis-32"
              aria-label="Link name"
              placeholder="Name"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
              onKeyDown={linkKeys}
              disabled={adding}
            />
            <Button size="sm" variant="outline" onClick={closeLink} disabled={adding}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => void addLink()} disabled={adding}>
              <Plus />
              Add
            </Button>
          </div>
        ) : null}
        {detail.files.length ? (
          <div className="divide-y divide-border">
            {detail.files.map((f) => (
              <FileRow key={f.id} file={f} onRemove={() => void remove(f)} />
            ))}
          </div>
        ) : !linking ? (
          <div className="px-3.5 py-6 text-center text-sm text-muted-foreground">No files yet</div>
        ) : null}
      </CardContent>
      {isDragging ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-background/80 text-sm font-medium text-primary">
          Drop to attach
        </div>
      ) : null}
      {dialog}
    </Card>
  );
}
