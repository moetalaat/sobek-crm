// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import { EFFORTS, assistantSettings, providerInfos } from '@/lib/settings';
import { AssistantSettings } from '@/app/crm/components/settings/assistant-settings';

export const dynamic = 'force-dynamic';

export default function Page() {
  const { provider, effort, web } = assistantSettings();
  return (
    <Fragment key="assistant-settings">
      <AssistantSettings providers={providerInfos()} provider={provider} effort={effort} efforts={EFFORTS} web={web} />
    </Fragment>
  );
}
