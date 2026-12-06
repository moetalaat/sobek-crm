// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

/** The sign-in error line: `error` is set after a refused password; `wait` is the lockout in seconds. */
export function loginMessage(error?: string, wait?: string): string | null {
  if (!error) return null;
  const seconds = Number(wait);
  if (seconds > 0) return `Too many attempts. Try again in ${Math.ceil(seconds / 60)} min.`;
  return 'Wrong password';
}
