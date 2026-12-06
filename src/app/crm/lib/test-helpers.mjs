// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
export function fakeStorage(raw = null) {
  let value = raw;
  return {
    getItem: () => value,
    setItem: (_key, v) => {
      value = String(v);
    },
    removeItem: () => {
      value = null;
    },
  };
}

export function stream(chunks) {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

export async function all(it) {
  const out = [];
  for await (const x of it) out.push(x);
  return out;
}
