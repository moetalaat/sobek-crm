// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Labels, ModuleKey } from '@/lib/crmTypes';
import { errorList, jsonFetch } from '@/app/crm/lib/api';
import { countLabel, defaultMassField, massFields } from '@/app/crm/lib/bulk';
import { formDefaults, toPayload } from '@/app/crm/lib/form-values';
import type { FormValue } from '@/app/crm/lib/form-values';
import { FieldInput } from '@/app/crm/components/sheet/field-input';

// "Update field" on a list's ticked rows (checklist B4), in C components/layouts/mail/components/create-label.tsx's
// dialog: one field, one new value, for every ticked record. Nothing picked clears the field; tags are replaced.

type Props = {
  module: ModuleKey;
  ids: number[];
  open: boolean;
  onOpenChange(open: boolean): void;
  /** After a save with no errors: the selection clears. */
  onDone(): void;
};

/** The form, mounted while the dialog is open, so each opening starts afresh. `saving` is the dialog's: it holds while a save runs. */
function MassUpdateForm({
  module,
  ids,
  saving,
  setSaving,
  onClose,
  onDone,
}: {
  module: ModuleKey;
  ids: number[];
  saving: boolean;
  setSaving(saving: boolean): void;
  onClose(): void;
  onDone(): void;
}) {
  const router = useRouter();
  const fields = useMemo(() => massFields(module), [module]);
  const empty = useMemo(() => formDefaults(module), [module]);
  const [key, setKey] = useState(() => defaultMassField(module).key);
  const [value, setValue] = useState<FormValue>(() => empty[key] ?? null);
  const [labels, setLabels] = useState<Labels>({});
  const [alert, setAlert] = useState<string | null>(null);
  const field = fields.find((f) => f.key === key) ?? fields[0];

  const pick = (next: string) => {
    setKey(next);
    setValue(empty[next] ?? null);
    setAlert(null);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const patch = { [key]: toPayload(module, { [key]: value })[key] ?? null };
    const res = await jsonFetch('/api/crm/records', { method: 'PATCH', json: { ids, patch } });
    setSaving(false);
    // Some records may have saved even when others didn't.
    router.refresh();
    if (!res.ok || res.errors.length) {
      setAlert(errorList(res.errors) || "Couldn't save");
      return;
    }
    onDone();
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-start">Mass update {countLabel(module, ids.length)}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        {alert ? (
          <Alert variant="destructive" appearance="light" size="sm">
            <AlertIcon>
              <CircleAlert />
            </AlertIcon>
            <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{alert}</AlertTitle>
          </Alert>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="mass-update-field">Field</Label>
          <Select value={key} onValueChange={pick}>
            <SelectTrigger id="mass-update-field">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fields.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="mass-update-value">New value</Label>
          <FieldInput
            key={key}
            id="mass-update-value"
            field={field}
            value={value}
            labels={labels}
            onChange={(next, label) => {
              if (label && typeof next === 'number') setLabels((prev) => ({ ...prev, [next]: label }));
              setValue(next);
            }}
          />
        </div>
      </div>
      <DialogFooter>
        <div className="flex gap-2 justify-end">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            Save
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export function MassUpdateDialog({ module, ids, open, onOpenChange, onDone }: Props) {
  // While the PATCH runs, Escape, a click outside and × leave the dialog open, so its errors have somewhere to show.
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => (o || !saving) && onOpenChange(o)}>
      <DialogContent className="rounded-lg">
        <MassUpdateForm
          module={module}
          ids={ids}
          saving={saving}
          setSaving={setSaving}
          onClose={() => onOpenChange(false)}
          onDone={onDone}
        />
      </DialogContent>
    </Dialog>
  );
}
