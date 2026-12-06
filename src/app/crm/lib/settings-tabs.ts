// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.

// The six Settings tabs (checklist E1): a route each, /crm/settings/<key>.

export const SETTINGS_TABS = [
  { key: 'connect', label: 'Connect' },
  { key: 'profile', label: 'Profile' },
  { key: 'playbook', label: 'Playbook' },
  { key: 'pitch', label: 'Pitch rules' },
  { key: 'assistant', label: 'Assistant' },
  { key: 'brand', label: 'Brand' },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]['key'];

/** The tab named by the old ?tab= query; an absent or unknown one is Connect. */
export function tabFromQuery(tab?: string): SettingsTab {
  return SETTINGS_TABS.find((t) => t.key === tab)?.key ?? 'connect';
}
