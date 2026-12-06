// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { History, House, Kanban, MapPin, Sparkles } from 'lucide-react';
import { MODULE_KEYS, MODULES } from '@/lib/crmTypes';
import type { ModuleKey } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import type { NavConfig, NavItem } from './types';

export { MODULE_ICONS };

const GROUPS = ['Sales', 'Activities', 'Outreach'] as const;

function moduleItem(module: ModuleKey): NavItem {
  const { name, single } = MODULES[module];
  return {
    id: module,
    title: name,
    icon: MODULE_ICONS[module],
    path: `/crm/${module}`,
    new: { tooltip: `New ${single}`, path: `/crm/${module}/new` },
  };
}

/** Sobek's sidebar: the top pages, then each module group under its heading. Settings is in the account menu. */
export const MAIN_NAV: NavConfig = [
  { id: 'home', title: 'Home', icon: House, path: '/crm' },
  { id: 'pipeline', title: 'Pipeline', icon: Kanban, path: '/crm/pipeline' },
  { id: 'activity', title: 'Activity', icon: History, path: '/crm/activity' },
  { id: 'assistant', title: 'Assistant', icon: Sparkles, path: '/crm/assistant' },
  { id: 'find', title: 'Find businesses', icon: MapPin, path: '/crm/find' },
  ...GROUPS.flatMap((group): NavItem[] => [
    { id: group.toLowerCase(), heading: group },
    ...MODULE_KEYS.filter((m) => MODULES[m].group === group).map(moduleItem),
  ]),
];
