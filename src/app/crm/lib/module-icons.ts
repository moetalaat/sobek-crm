// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import {
  Building2,
  CalendarDays,
  Contact,
  Handshake,
  ListTodo,
  Mail,
  Package,
  Phone,
  Target,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ModuleKey } from '@/lib/crmTypes';

// A .ts module, not .tsx, so the node tests of the lib modules that use it can load it.

/** One icon per module: the nav, search, record pages and the activity feed. */
export const MODULE_ICONS: Record<ModuleKey, LucideIcon> = {
  leads: Target,
  contacts: Contact,
  accounts: Building2,
  deals: Handshake,
  tasks: ListTodo,
  meetings: CalendarDays,
  calls: Phone,
  offerings: Package,
  messages: Mail,
};
