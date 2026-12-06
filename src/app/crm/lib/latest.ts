// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
/** Ticket counter: a late reply checks isLatest(n) before it writes. */
export function createLatest(): { next(): number; isLatest(n: number): boolean } {
  let current = 0;
  return {
    next: () => ++current,
    isLatest: (n) => n === current,
  };
}
