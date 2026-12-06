// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { ReactNode } from 'react';
import { ClassicLayout } from './layouts/classic';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <ClassicLayout>{children}</ClassicLayout>;
}
