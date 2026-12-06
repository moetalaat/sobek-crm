// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { WaLine } from '@/lib/crmTypes';
import type { WaNumber } from '@/lib/phone';
import type { LastSend, NumberCheck } from '@/lib/whatsapp/send';
import { errorText } from './api';

// The message page's WhatsApp pieces (checklist C13, E10, E11): the send dialog's client guard and button label, the
// WhatsApp line's state text and the "Mark sent" patch. Nothing here sends anything.

export type SendState = {
  loaded: boolean;
  blocked: string | null;
  linked: boolean;
  numberOk: boolean;
  offWhatsApp: boolean;
  checking: boolean;
  hasText: boolean;
  files: number;
  wait: number;
  uploading: boolean;
  sending: boolean;
  repeat: boolean;
};

/** Send is on only when loaded, not blocked, linked, the number valid and not known to be off WhatsApp, no check
 *  running, text or a file, no countdown, no upload and no send under way. */
export function canSend(s: SendState): boolean {
  return (
    s.loaded &&
    !s.blocked &&
    s.linked &&
    s.numberOk &&
    !s.offWhatsApp &&
    !s.checking &&
    (s.hasText || s.files > 0) &&
    s.wait <= 0 &&
    !s.uploading &&
    !s.sending
  );
}

/** The Send button's text. */
export function sendLabel(s: SendState): string {
  if (s.sending) return 'Sending…';
  if (s.wait > 0) return `Wait ${s.wait} s`;
  return s.repeat ? 'Send anyway' : 'Send';
}

const STATE_TEXT: Record<WaLine['status'], string> = {
  unconfirmed: 'Not confirmed: check the phone',
  pending: 'Sending',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  error: 'Not delivered',
};

/** How far the message got on WhatsApp; a reply from the number wins. */
export function waStateText(line: Pick<WaLine, 'status' | 'replied'>): string {
  return line.replied ? 'Replied' : STATE_TEXT[line.status];
}

/** The PATCH body of "Mark sent": the UTC day, as the server's own WhatsApp send writes it. */
export function markSentPatch(now: Date): { data: { status: 'Sent'; sentOn: string } } {
  return { data: { status: 'Sent', sentOn: now.toISOString().slice(0, 10) } };
}

/** What the dialog knows about the number in its To box. */
export type NumState = { number: WaNumber | { error: string }; check: NumberCheck | null; last: LastSend | null };

/** The number state a /check reply gives. A reply that failed leaves nothing the client has parsed, so the number
 *  becomes an error with no check and no earlier send: Send stays off and no stale repeat is carried over. */
export function checkReply(res: { ok: boolean; status: number; body: (Partial<NumState> & { errors?: unknown }) | null }): NumState {
  const b = res.body;
  if (res.ok && b?.number) return { number: b.number, check: b.check ?? null, last: b.last ?? null };
  return { number: { error: errorText(b?.errors, `Couldn't read the number (${res.status})`) }, check: null, last: null };
}
