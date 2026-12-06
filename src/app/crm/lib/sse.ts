// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { Chat } from '@/lib/agent/assistant';

/** One event of an /api/assistant reply. `chat` comes only when the turn created the chat. */
export type ChatFrame =
  | { type: 'chat'; chat: Chat }
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string }
  | { type: 'error'; message: string }
  | { type: 'done' };

const BLANK_LINE = /\r?\n\r?\n/;

function asFrame(v: unknown): ChatFrame | null {
  if (!v || typeof v !== 'object') return null;
  const f = v as Record<string, unknown>;
  switch (f.type) {
    case 'text':
      return typeof f.text === 'string' ? { type: 'text', text: f.text } : null;
    case 'tool':
      return typeof f.name === 'string' ? { type: 'tool', name: f.name } : null;
    case 'error':
      return typeof f.message === 'string' ? { type: 'error', message: f.message } : null;
    case 'chat':
      return f.chat && typeof f.chat === 'object' && typeof (f.chat as { id?: unknown }).id === 'number'
        ? { type: 'chat', chat: f.chat as Chat }
        : null;
    case 'done':
      return { type: 'done' };
    default:
      return null;
  }
}

/** The frames in one event: each `data:` line that holds a frame's JSON. */
function* framesOf(event: string): Generator<ChatFrame> {
  for (const line of event.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    let frame: ChatFrame | null = null;
    try {
      frame = asFrame(JSON.parse(line.slice(5)));
    } catch {
      // Not JSON: skipped.
    }
    if (frame) yield frame;
  }
}

/**
 * The frames of a server-sent event stream, in order. Events end at a blank line, so a frame split across chunks
 * is joined; lines that don't parse are skipped; an event the stream cut short is dropped. It ends with the stream,
 * whether or not a `done` frame came.
 */
export async function* readFrames(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatFrame> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let ended = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        ended = true;
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      let blank: RegExpExecArray | null;
      while ((blank = BLANK_LINE.exec(buffer))) {
        const event = buffer.slice(0, blank.index);
        buffer = buffer.slice(blank.index + blank[0].length);
        yield* framesOf(event);
      }
    }
  } finally {
    // Left early (or the read failed): let the stream go.
    if (!ended) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
