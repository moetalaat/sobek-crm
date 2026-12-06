// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useRef, useState } from 'react';
import { MODULES, fieldOf, joinTags, splitTags } from '@/lib/crmTypes';
import type { RecordDetail } from '@/lib/crmTypes';
import { isEmptyValue } from '@/app/crm/lib/record';
import { FieldValue } from '@/app/crm/components/common/field-value';
import { TagInput } from '@/app/crm/components/sheet/tag-input';

// The lead sheet's Details tab (checklist D6): the tags, saved at once on every change, then the fields the sheet
// doesn't show elsewhere, read-only. Empty fields and the offer fields are left out.

/** Shown above the tabs or as the tags, so this tab leaves them out. */
const SHOWN = new Set([
  'firstName', 'lastName', 'title', 'company', 'industry', 'email', 'phone', 'website', 'bestChannel', 'city', 'country',
  'status', 'tags', 'googleRating', 'googleReviews', 'linkedin', 'instagram', 'facebook', 'tiktok', 'x', 'youtube',
]);

const tagsField = fieldOf('leads', 'tags');

export function LeadDetails({ detail, onSave }: { detail: RecordDetail; onSave(data: { tags: string | null }): Promise<boolean> }) {
  const { record, labels } = detail;
  const server = String(record.data.tags ?? '');
  // The tags as the owner left them, ahead of the save; the server's own take over when they change.
  const [tags, setTags] = useState(() => splitTags(server));
  const [seen, setSeen] = useState(server);
  // Saves go one at a time, always with the newest list, and the server's tags are taken back only once none is
  // left to send: a reply to an earlier save must not undo a tag added or removed since.
  const busy = useRef(false);
  const newest = useRef<string[]>(tags);
  if (seen !== server && !busy.current) {
    setSeen(server);
    setTags(splitTags(server));
    newest.current = splitTags(server);
  }
  const fields = MODULES.leads.sections
    .filter((s) => !s.offering)
    .flatMap((s) => s.fields)
    .filter((f) => !SHOWN.has(f.key) && !isEmptyValue(record.data[f.key]));

  const change = async (next: string[]) => {
    setTags(next);
    newest.current = next;
    if (busy.current) return;
    busy.current = true;
    let saved = splitTags(server);
    while (newest.current.join('\n') !== saved.join('\n')) {
      const sending = newest.current;
      const ok = await onSave({ tags: sending.length ? joinTags(sending) : null });
      if (!ok) {
        newest.current = saved;
        setTags(saved);
        break;
      }
      saved = sending;
    }
    busy.current = false;
  };

  return (
    <div className="space-y-5 py-2">
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{tagsField?.label ?? 'Tags'}</h3>
        <TagInput value={tags} onChange={(t) => void change(t)} />
      </div>
      {fields.length ? (
        <dl className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm max-sm:grid-cols-1 max-sm:gap-y-1">
          {fields.map((f) => (
            <div key={f.key} className="contents max-sm:block max-sm:mb-2">
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">
                {/* The long fields show whole, wrapped; FieldValue would cut a description to its first line. */}
                {f.type === 'textarea' || f.wide ? (
                  <span className="whitespace-pre-wrap">{String(record.data[f.key])}</span>
                ) : (
                  <FieldValue field={f} value={record.data[f.key]} labels={labels} />
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
