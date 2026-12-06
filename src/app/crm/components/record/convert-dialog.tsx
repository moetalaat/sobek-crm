// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useId, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { fieldOf } from '@/lib/crmTypes';
import type { CrmRecord, Field, Labels } from '@/lib/crmTypes';
import { jsonFetch } from '@/app/crm/lib/api';
import { toPayload } from '@/app/crm/lib/form-values';
import type { FormValues } from '@/app/crm/lib/form-values';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { convertErrorText, identityName } from '@/app/crm/lib/record';
import { notify } from '@/app/crm/components/common/notify';
import { FieldInput } from '@/app/crm/components/sheet/field-input';

// Converting a lead (checklist C15), in the mass-update dialog's frame: the account and the contact the lead becomes,
// and "Also create a deal" with its name, amount, closing date and stage. The server moves the lead's notes, files and
// related records to the contact, then deletes the lead.

const DEAL_FIELDS: { key: string; label: string }[] = [
  { key: 'name', label: 'Deal name' },
  { key: 'amount', label: 'Amount' },
  { key: 'closingDate', label: 'Closing date' },
  { key: 'stage', label: 'Stage' },
];

const NO_LABELS: Labels = {};

type Converted = { contactId: number; accountId: number | null; dealId: number | null };

/** The form, mounted while the dialog is open, so each opening starts afresh. `saving` is the dialog's: it holds while the POST runs. */
function ConvertForm({
  lead,
  saving,
  setSaving,
  onClose,
  onConverted,
}: {
  lead: CrmRecord;
  saving: boolean;
  setSaving(saving: boolean): void;
  onClose(): void;
  onConverted(contactId: number): void;
}) {
  const id = useId();
  const name = identityName(lead);
  const company = lead.data.company ? String(lead.data.company) : null;
  const [withDeal, setWithDeal] = useState(false);
  const [deal, setDeal] = useState<FormValues>(() => ({
    name: `${company ?? name} deal`,
    amount: '',
    closingDate: '',
    stage: 'Qualification',
  }));
  const [alert, setAlert] = useState<string | null>(null);
  const AccountIcon = MODULE_ICONS.accounts;
  const ContactIcon = MODULE_ICONS.contacts;

  const convert = async () => {
    if (saving) return;
    setSaving(true);
    setAlert(null);
    const p = toPayload('deals', deal);
    const res = await jsonFetch<Converted>(`/api/crm/records/${lead.id}/convert`, {
      method: 'POST',
      json: { deal: withDeal ? { name: p.name, amount: p.amount, stage: p.stage, closingDate: p.closingDate } : null },
    });
    if (!res.ok || !res.data?.contactId) {
      setSaving(false);
      // "lastName: required" reads "Last Name is required: add it to the lead first".
      setAlert(convertErrorText(res.errors) || "Couldn't convert");
      return;
    }
    // Saving stays on: the page leaves for the contact.
    notify.success('Lead converted');
    onConverted(res.data.contactId);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-start [overflow-wrap:anywhere]">Convert {name}</DialogTitle>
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
        <div className="space-y-2.5 text-sm">
          {company ? (
            <div className="flex min-w-0 items-center gap-2">
              <AccountIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">Account</span>
              <span className="truncate font-medium text-mono">{company}</span>
            </div>
          ) : null}
          <div className="flex min-w-0 items-center gap-2">
            <ContactIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Contact</span>
            <span className="truncate font-medium text-mono">{name}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch id={`${id}-deal`} size="sm" checked={withDeal} onCheckedChange={setWithDeal} />
          <Label htmlFor={`${id}-deal`}>Also create a deal</Label>
        </div>
        {withDeal
          ? DEAL_FIELDS.map(({ key, label }) => {
              const field = fieldOf('deals', key) as Field;
              return (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`${id}-${key}`}>{label}</Label>
                  <FieldInput
                    id={`${id}-${key}`}
                    field={field}
                    value={deal[key] ?? null}
                    labels={NO_LABELS}
                    onChange={(value) => setDeal((prev) => ({ ...prev, [key]: value }))}
                  />
                </div>
              );
            })
          : null}
      </div>
      <DialogFooter>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void convert()} disabled={saving}>
            Convert
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export function ConvertDialog({
  lead,
  open,
  onOpenChange,
  onConverted,
}: {
  lead: CrmRecord;
  open: boolean;
  onOpenChange(open: boolean): void;
  /** After "Lead converted": the lead is gone, the page goes to the contact. */
  onConverted(contactId: number): void;
}) {
  // While the POST runs, Escape, a click outside and × leave the dialog open: the conversion goes on either way.
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => (o || !saving) && onOpenChange(o)}>
      <DialogContent className="rounded-lg" aria-describedby={undefined}>
        <ConvertForm lead={lead} saving={saving} setSaving={setSaving} onClose={() => onOpenChange(false)} onConverted={onConverted} />
      </DialogContent>
    </Dialog>
  );
}
