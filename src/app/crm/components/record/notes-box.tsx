// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { ExternalLink, Lightbulb, Pencil, StickyNote, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Note, RecordDetail } from '@/lib/crmTypes';
import { ago } from '@/app/crm/lib/activity';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { sourceLabel, webSource } from '@/app/crm/lib/related';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';

// C app/crm/company/company-records-notes.tsx (the notes) and company-extended-comments.tsx (the findings in the
// details column): a compose box over the list, newest first (checklist C10). Add returns the detail; an edit or a
// delete reloads it. A refused write shows its reason in a toast and keeps what was typed.

type Kind = 'note' | 'finding';

const WORD: Record<Kind, string> = { note: 'note', finding: 'finding' };

/** Ctrl or Cmd with Enter. */
const isSave = (e: KeyboardEvent) => e.key === 'Enter' && (e.ctrlKey || e.metaKey);

/** The body (and for a finding the source link) fields with their Cancel and Save, shared by the compose box and an edit. */
function Editor({
  kind,
  body,
  source,
  onBody,
  onSource,
  onSave,
  onCancel,
  canSave,
  saving,
  showActions,
  placeholder,
  label,
  autoFocus,
  textareaRef,
}: {
  kind: Kind;
  body: string;
  source: string;
  onBody(v: string): void;
  onSource(v: string): void;
  onSave(): void;
  onCancel(): void;
  canSave: boolean;
  saving: boolean;
  showActions: boolean;
  placeholder?: string;
  label?: string;
  autoFocus?: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
}) {
  const keys = (e: KeyboardEvent) => {
    if (isSave(e)) {
      e.preventDefault();
      if (canSave) onSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  };
  return (
    <div className="space-y-2">
      <Textarea
        ref={textareaRef}
        variant="sm"
        rows={showActions ? 3 : 2}
        value={body}
        placeholder={placeholder}
        aria-label={label}
        autoFocus={autoFocus}
        onChange={(e) => onBody(e.target.value)}
        onKeyDown={keys}
        disabled={saving}
      />
      {showActions ? (
        <div className="flex flex-wrap items-center gap-2">
          {kind === 'finding' ? (
            <Input
              variant="sm"
              className="min-w-0 flex-1 basis-40"
              placeholder="Source link"
              aria-label="Source link"
              value={source}
              onChange={(e) => onSource(e.target.value)}
              onKeyDown={keys}
              disabled={saving}
            />
          ) : (
            <span className="flex-1" />
          )}
          <Button size="sm" variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={onSave} disabled={!canSave || saving}>
            Save
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function NoteItem({
  note,
  now,
  onChange,
}: {
  note: Note;
  now: number;
  onChange(d?: RecordDetail): void;
}) {
  const zone = useTimeZone();
  const { confirm, dialog } = useConfirm();
  const word = WORD[note.kind];
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const [source, setSource] = useState(note.source ?? '');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const Icon = note.kind === 'finding' ? Lightbulb : StickyNote;

  const begin = () => {
    setBody(note.body);
    setSource(note.source ?? '');
    setEditing(true);
  };

  const nextSource = note.kind === 'finding' ? source.trim() || null : note.source;
  const changed = body.trim() !== note.body.trim() || nextSource !== note.source;

  /** The detail the server holds now, or nothing when it can't be read (the page then refreshes). */
  const reload = async () => {
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${note.recordId}`);
    onChange(res.ok && res.data ? res.data : undefined);
  };

  const save = async () => {
    if (busy.current || !body.trim() || !changed) return;
    busy.current = true;
    setSaving(true);
    const res = await jsonFetch(`/api/crm/notes/${note.id}`, { method: 'PATCH', json: { body: body.trim(), source: nextSource } });
    if (!res.ok) {
      busy.current = false;
      setSaving(false);
      notify.error(errorText(res.errors, `Couldn't save the ${word}`));
      return;
    }
    // The editor stays, saving, until the new text is in: the old one never shows in between.
    await reload();
    busy.current = false;
    setSaving(false);
    setEditing(false);
  };

  const remove = async () => {
    if (busy.current) return;
    const ok = await confirm({ title: `Delete ${word}`, description: 'This cannot be undone.', action: `Delete ${word}`, destructive: true });
    if (!ok || busy.current) return;
    busy.current = true;
    const res = await jsonFetch(`/api/crm/notes/${note.id}`, { method: 'DELETE' });
    if (!res.ok) {
      busy.current = false;
      notify.error(errorText(res.errors, `Couldn't delete the ${word}`));
      return;
    }
    await reload();
    busy.current = false;
  };

  return (
    <Card data-note={note.kind} className="shadow-none p-3">
      {editing ? (
        <Editor
          kind={note.kind}
          body={body}
          source={source}
          onBody={setBody}
          onSource={setSource}
          onSave={() => void save()}
          onCancel={() => setEditing(false)}
          canSave={!!body.trim() && changed}
          saving={saving}
          showActions
          label={note.kind === 'finding' ? 'Finding text' : 'Note text'}
          autoFocus
        />
      ) : (
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 grow space-y-1">
            <div className="whitespace-pre-wrap text-sm text-mono [overflow-wrap:anywhere]">{note.body}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              <span>{ago(note.createdAt, now, zone)}</span>
              {webSource(note.source) ? (
                <a
                  href={note.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={note.source}
                  className="inline-flex min-w-0 items-center gap-1 hover:text-primary"
                >
                  <span className="truncate">{sourceLabel(note.source)}</span>
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : note.source ? (
                <span title={note.source} className="min-w-0 truncate">
                  {sourceLabel(note.source)}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center">
            <Button size="sm" variant="ghost" mode="icon" aria-label={`Edit ${word}`} title={`Edit ${word}`} onClick={begin}>
              <Pencil />
            </Button>
            <Button size="sm" variant="ghost" mode="icon" aria-label={`Delete ${word}`} title={`Delete ${word}`} onClick={() => void remove()}>
              <X />
            </Button>
          </div>
        </div>
      )}
      {dialog}
    </Card>
  );
}

export function NotesBox({
  recordId,
  kind,
  notes,
  now,
  onChange,
}: {
  recordId: number;
  kind: Kind;
  notes: Note[];
  /** The server's clock when it rendered the page, for "ago". */
  now: number;
  /** The detail after a change, or nothing when it couldn't be read back (the caller refreshes). */
  onChange(d?: RecordDetail): void;
}) {
  const word = WORD[kind];
  const [body, setBody] = useState('');
  const [source, setSource] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const mine = notes.filter((n) => n.kind === kind);

  const clear = () => {
    setBody('');
    setSource('');
    box.current?.blur();
  };

  const add = async () => {
    if (busy.current || !body.trim()) return;
    busy.current = true;
    setSaving(true);
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${recordId}/notes`, {
      method: 'POST',
      json: { kind, body: body.trim(), source: kind === 'finding' ? source.trim() || null : null },
    });
    busy.current = false;
    setSaving(false);
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, `Couldn't add the ${word}`));
      return;
    }
    setBody('');
    setSource('');
    onChange(res.data);
  };

  return (
    <div className="space-y-3">
      <Editor
        kind={kind}
        body={body}
        source={source}
        onBody={setBody}
        onSource={setSource}
        onSave={() => void add()}
        onCancel={clear}
        canSave={!!body.trim()}
        saving={saving}
        showActions={!!body.trim()}
        placeholder={kind === 'finding' ? 'Add a finding' : 'Add a note'}
        label={kind === 'finding' ? 'New finding' : 'New note'}
        textareaRef={box}
      />
      {mine.map((n) => (
        <NoteItem key={n.id} note={n} now={now} onChange={onChange} />
      ))}
    </div>
  );
}
