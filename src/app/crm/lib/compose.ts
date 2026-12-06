// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { CrmRecord, Values } from '@/lib/crmTypes';

// Compose: the record sheet for a new message (checklist C14).

/** A new message about this record: related to it, by email when it has one, about its offer when it has one. */
export function composePrefill(record: Pick<CrmRecord, 'id' | 'data'>): Values {
  const out: Values = { related: record.id };
  const { email, offer } = record.data;
  if (email) {
    out.channel = 'Email';
    out.to = String(email);
  }
  if (offer) out.subject = String(offer);
  return out;
}

/** Compose's starting values: a Draft unless the prefill sets a status. */
export function composeValues(values: Values): Values {
  return { ...values, status: values.status || 'Draft' };
}

/** The toast once a message is saved. */
export function savedText(status: unknown): string {
  return status === 'Sent' ? 'Message saved' : 'Draft saved';
}
