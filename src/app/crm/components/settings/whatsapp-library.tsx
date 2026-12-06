// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { errorList, jsonFetch } from '@/app/crm/lib/api';
import { FILE_ICONS, fileKind, fileMeta, oversize } from '@/app/crm/lib/files';
import type { LibraryFile } from '@/lib/whatsapp/library';

/** The WhatsApp files card (checklist E5): files sent to many leads, uploaded once. `onChange` reloads the overview. */
export function WhatsAppLibrary({ files, onChange }: { files: LibraryFile[]; onChange: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();

  async function upload(list: FileList | null) {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    // One file over the limit stops the whole upload.
    const { message } = oversize(picked);
    if (message) return setErr(message);
    const form = new FormData();
    for (const f of picked) form.append('file', f);
    setUploading(true);
    setErr(null);
    const res = await jsonFetch<{ added: number[] }>('/api/whatsapp/library', { method: 'POST', body: form });
    setUploading(false);
    if (!res.ok) setErr(errorList(res.errors) || `Upload failed (${res.status})`);
    else {
      const count = res.data?.added.length ?? picked.length;
      notify.success(count > 1 ? `${count} files added` : 'File added');
    }
    await onChange();
  }

  async function remove(f: LibraryFile) {
    if (!(await confirm({ title: `Delete ${f.name}?`, action: 'Delete', destructive: true }))) return;
    const res = await jsonFetch(`/api/whatsapp/library/${f.id}`, { method: 'DELETE' });
    if (res.ok) notify.success('File deleted');
    else notify.error("Couldn't delete it");
    await onChange();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="inline-flex items-center gap-2">
          WhatsApp files
          {files.length ? <Badge variant="secondary">{files.length}</Badge> : null}
        </CardTitle>
        <Button variant="outline" size="sm" disabled={uploading} onClick={() => input.current?.click()}>
          <Upload />
          {uploading ? 'Uploading…' : 'Upload'}
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label="Choose files to upload"
          onChange={(e) => {
            void upload(e.target.files);
            // So the same file can be picked again.
            e.target.value = '';
          }}
        />
      </CardHeader>
      <CardContent className="p-0">
        {err ? <p className="px-5 pt-4 text-sm text-destructive">{err}</p> : null}
        {files.length ? (
          <ul className="divide-y divide-border">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <img src={FILE_ICONS[fileKind({ kind: 'file', name: f.name, mime: f.mime }) as keyof typeof FILE_ICONS]} alt="" className="size-6 shrink-0" />
                <a className="min-w-0 truncate font-medium hover:underline" href={f.url} target="_blank" rel="noreferrer">
                  {f.name}
                </a>
                <span className="shrink-0 text-muted-foreground">{fileMeta({ kind: 'file', size: f.size })}</span>
                <span className="ms-auto flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" asChild>
                    <a href={`${f.url}?download`} aria-label={`Download ${f.name}`}>
                      <Download />
                    </a>
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${f.name}`} onClick={() => void remove(f)}>
                    <Trash2 />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">
            Files you send to many leads, uploaded once: a company profile, a portfolio video. Pick them when sending; a lead's own
            files are there too.
          </p>
        )}
      </CardContent>
      {dialog}
    </Card>
  );
}
