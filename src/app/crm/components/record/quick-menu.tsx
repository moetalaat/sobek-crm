// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button, ButtonArrow } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { optionColor } from '@/lib/crmTypes';
import type { CrmRecord, Field, RecordDetail } from '@/lib/crmTypes';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import { isEmptyValue } from '@/app/crm/lib/record';
import { notify } from '@/app/crm/components/common/notify';
import { OptionDot } from '@/app/crm/components/common/option-dot';

// A select field's quick menu (checklist C5), in the dropdown button of C's page header: a chip with the option's
// dot and the value (the field's label while empty), and a menu of the options with a check on the current one, plus
// "Clear" when set. A pick saves at once. The chip follows the record it is given, so a refused value (a lead's
// "Ready to pitch" without an offering) leaves it as it was, and the toast says why; a save hands the detail the
// server returns to `onSaved`, whose caller shows it and refreshes.

export function QuickMenu({ record, field, onSaved }: { record: CrmRecord; field: Field; onSaved(d: RecordDetail): void }) {
  const [saving, setSaving] = useState(false);
  const value = record.data[field.key];
  const current = isEmptyValue(value) ? null : String(value);

  const save = async (next: string | null) => {
    if (saving || next === current) return;
    setSaving(true);
    const res = await jsonFetch<RecordDetail>(`/api/crm/records/${record.id}`, {
      method: 'PATCH',
      json: { data: { [field.key]: next } },
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      notify.error(errorText(res.errors, "Couldn't save"));
      return;
    }
    onSaved(res.data);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={saving}
          title={field.label}
          aria-label={current ? `${field.label}: ${current}` : field.label}
          className="max-w-full"
        >
          <OptionDot color={current ? optionColor(field, current) : null} />
          <span className="truncate">{current ?? field.label}</span>
          <ButtonArrow />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[180px]">
        {(field.options ?? []).map((o) => (
          <DropdownMenuItem key={o.v} data-active={o.v === current} onSelect={() => void save(o.v)}>
            <OptionDot color={o.c} />
            <span className="grow">{o.v}</span>
            {o.v === current ? <Check className="size-4" /> : null}
          </DropdownMenuItem>
        ))}
        {current ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void save(null)}>
              <X />
              Clear
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
