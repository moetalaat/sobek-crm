// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { History, Lightbulb, Package, StickyNote } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ACTIVITY_MODULES, MODULES, fieldOf, isModule, recordName, subtitle } from '@/lib/crmTypes';
import type { CrmRecord, Field, Labels, ModuleKey, RecordDetail } from '@/lib/crmTypes';
import type { FeedEntry } from '@/app/crm/lib/activity';
import { errorList } from '@/app/crm/lib/api';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';

// The record page's logic (checklist C1-C5, C8, C16, C18): what the header, the details column and the tabs show.

type Named = Pick<CrmRecord, 'module' | 'name' | 'data'>;

// The pipeline's dead ends: a record there has no progress to show.
const DEAD_END = /lost|not a fit|cancel/i;

/** How far a record is along its board field (C4); null for a module without one, an empty value or a dead end. */
export function progress(module: ModuleKey, value: unknown): { steps: string[]; index: number; color: string | null } | null {
  const key = MODULES[module].kanban;
  const field = key ? fieldOf(module, key) : undefined;
  if (!field?.options || value === null || value === undefined || value === '') return null;
  const steps = field.options.filter((o) => !DEAD_END.test(o.v));
  const index = steps.findIndex((o) => o.v === value);
  if (index < 0) return null;
  return { steps: steps.map((o) => o.v), index, color: steps[index].c ?? null };
}

/** The fields with a quick menu on the record page (C5); none for contacts and meetings. */
export const PICKERS: Partial<Record<ModuleKey, string[]>> = {
  leads: ['status', 'rating'],
  accounts: ['type'],
  deals: ['stage'],
  tasks: ['status'],
  calls: ['status'],
  offerings: ['status'],
  messages: ['status'],
};

export function pickerFields(module: ModuleKey): Field[] {
  return (PICKERS[module] ?? []).map((key) => fieldOf(module, key)).filter((f): f is Field => !!f);
}

/** The name, a lead's company when it has none, else "Untitled <single>" (C3). */
export function identityName(r: Named): string {
  return r.name?.trim() || recordName(r.module, r.data);
}

/** The page heading: a lead's company when it has one, else the name (C2). */
export function recordHeading(r: Named): string {
  return r.module === 'leads' && r.data.company ? String(r.data.company) : identityName(r);
}

/** The line under the name on the identity card: a lead with a company (which heads the page) reads
 *  title · city · niche; everything else reads as its subtitle (C3). */
export function identitySubtitle(r: CrmRecord, labels: Labels): string {
  if (r.module === 'leads' && r.data.company) {
    return [r.data.title, r.data.city, r.data.industry].filter(Boolean).map(String).join(' · ');
  }
  return subtitle(r, labels);
}

export type TabKey = 'overview' | 'intel' | 'offering' | 'files' | 'activities' | 'messages' | 'notes' | 'timeline';

const TAB_LABELS: Record<TabKey, string> = {
  overview: 'Overview',
  intel: 'Intel',
  offering: 'Offering',
  files: 'Files',
  activities: 'Activities',
  messages: 'Messages',
  notes: 'Notes',
  timeline: 'Timeline',
};

const PERSON_TABS: TabKey[] = ['overview', 'intel', 'offering', 'activities', 'messages', 'notes', 'timeline'];
const ACTIVITY_TABS: TabKey[] = ['overview', 'timeline'];

const TABS: Record<ModuleKey, TabKey[]> = {
  leads: PERSON_TABS,
  contacts: PERSON_TABS,
  accounts: PERSON_TABS,
  deals: PERSON_TABS.filter((k) => k !== 'intel'),
  offerings: ['overview', 'files', 'notes', 'timeline'],
  messages: ['overview', 'notes', 'timeline'],
  tasks: ACTIVITY_TABS,
  meetings: ACTIVITY_TABS,
  calls: ACTIVITY_TABS,
};

function tabCount(key: TabKey, d: RecordDetail): number {
  const related = (test: (m: ModuleKey) => boolean) => d.related.filter((r) => test(r.module)).length;
  switch (key) {
    case 'offering':
      return d.files.length + related((m) => m === 'offerings');
    case 'files':
      return d.files.length;
    case 'activities':
      return related((m) => ACTIVITY_MODULES.includes(m));
    case 'messages':
      return related((m) => m === 'messages');
    case 'notes':
      return d.notes.filter((n) => n.kind === 'note').length;
    default:
      return 0;
  }
}

/** The record's tabs in order, each with its count (shown only above 0) (C8). */
export function recordTabs(module: ModuleKey, d: RecordDetail): { key: TabKey; label: string; count: number }[] {
  return TABS[module].map((key) => ({ key, label: TAB_LABELS[key], count: tabCount(key, d) }));
}

/** A timeline entry's icon by how its text starts (C18). */
function timelineIcon(text: string): LucideIcon {
  if (/^Finding/.test(text)) return Lightbulb;
  if (/^Note/.test(text)) return StickyNote;
  if (/^Offering/.test(text)) return Package;
  return History;
}

/** The record's timeline merged with "<Single> added: <name>" for each related record, newest first (C18). */
export function timelineEntries(d: RecordDetail): FeedEntry[] {
  const entries: FeedEntry[] = [
    ...d.timeline.map((t) => ({
      id: `timeline-${t.id}`,
      at: t.createdAt,
      actor: t.actor,
      text: t.text,
      detail: t.detail,
      icon: timelineIcon(t.text),
    })),
    ...d.related.map((r) => ({
      id: `related-${r.id}`,
      at: r.createdAt,
      actor: null,
      text: `${MODULES[r.module].single} added: ${identityName(r)}`,
      icon: MODULE_ICONS[r.module],
    })),
  ];
  return entries.sort((a, b) => b.at - a.at);
}

/** What the details card and the Overview panels leave out: the quick menus, the name fields and tags. */
function shown(module: ModuleKey): (f: Field) => boolean {
  const pickers = new Set(PICKERS[module] ?? []);
  const names = new Set(MODULES[module].nameKeys);
  return (f) => !pickers.has(f.key) && !names.has(f.key) && f.type !== 'tags';
}

/** The details card's rows: the first section's fields (C3). */
export function cardFields(module: ModuleKey): Field[] {
  return MODULES[module].sections[0].fields.filter(shown(module));
}

/** The Overview's detail panels: every later section but the Offering and a message's Body (C9). */
export function panelSections(module: ModuleKey): { title: string; fields: Field[] }[] {
  const keep = shown(module);
  return MODULES[module].sections
    .slice(1)
    .filter((s) => !s.offering && !(module === 'messages' && s.title === 'Body'))
    .map((s) => ({ title: s.title, fields: s.fields.filter(keep) }))
    .filter((s) => s.fields.length > 0);
}

export const isEmptyValue = (v: unknown) => v === null || v === undefined || v === '';

/** The empty fields of the card and the panels, which the "N empty fields" toggle shows (C3). */
export function emptyCount(r: Pick<CrmRecord, 'module' | 'data'>): number {
  const fields = [...cardFields(r.module), ...panelSections(r.module).flatMap((s) => s.fields)];
  return fields.filter((f) => isEmptyValue(r.data[f.key])).length;
}

export type Duplicate = { id: number; name: string; module: ModuleKey };

const isDuplicate = (x: unknown): x is Duplicate => {
  const d = x as Partial<Duplicate> | null;
  return !!d && typeof d === 'object' && typeof d.id === 'number' && typeof d.name === 'string' && isModule(d.module);
};

/** The possible duplicates the record sheet left for this new record (C16), read once: the entry is removed. */
export function takeDuplicates(storage: Pick<Storage, 'getItem' | 'removeItem'> | null, id: number): Duplicate[] {
  const key = `crm.dupes.${id}`;
  try {
    const raw = storage?.getItem(key);
    if (!raw) return [];
    storage?.removeItem(key);
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isDuplicate) : [];
  } catch {
    return [];
  }
}

/** A refused lead conversion's errors in words (B-M2): a contact, account or deal field by its label. A missing contact
 *  or account one says where to add it ("Last Name is required: add it to the lead first"); a missing deal one comes
 *  from the dialog, so it reads "Deal Name is required". Any other error as errorList gives it. */
export function convertErrorText(errors: string[]): string {
  return errors
    .map((e) => {
      const m = /^([\w.]+): (.*)$/.exec(e);
      if (!m) return errorList([e]);
      const onLead = fieldOf('contacts', m[1]) ?? fieldOf('accounts', m[1]);
      const label = (onLead ?? fieldOf('deals', m[1]))?.label;
      if (!label) return errorList([e]);
      if (m[2] !== 'required') return `${label}: ${m[2]}`;
      return onLead ? `${label} is required: add it to the lead first` : `${label} is required`;
    })
    .join('. ');
}
