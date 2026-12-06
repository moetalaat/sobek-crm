// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { CrmRecord, Labels, ModuleKey, Values } from '@/lib/crmTypes';
import { RecordSheet, type SheetRequest } from './record-sheet';

export type RecordSheetApi = {
  /** A new record, prefilled with `values`; `onClose` runs when it is left without saving. */
  openNew(module: ModuleKey, values?: Values, labels?: Labels, onClose?: () => void): void;
  openEdit(record: CrmRecord, labels: Labels): void;
  /** A new message (Compose); `onSaved` runs once it is saved. */
  openCompose(values?: Values, labels?: Labels, onSaved?: () => void): void;
};

type SheetState = { request: SheetRequest; open: boolean; key: number; at: string };

const RecordSheetContext = createContext<RecordSheetApi | null>(null);

/** The one record sheet of the CRM shell, opened from anywhere inside it with `useRecordSheet()`. */
export function RecordSheetProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const opened = useRef(0);

  // Each opening is a fresh form (a new key); the last one stays mounted while it animates out.
  const show = useCallback((request: SheetRequest) => {
    opened.current += 1;
    setSheet({ request, open: true, key: opened.current, at: window.location.pathname });
  }, []);

  const api = useMemo<RecordSheetApi>(
    () => ({
      openNew: (module, values, labels, onClose) => show({ mode: 'new', module, values, labels, onClose }),
      openEdit: (record, labels) => show({ mode: 'edit', record, labels }),
      openCompose: (values, labels, onSaved) => show({ mode: 'compose', values, labels, onSaved }),
    }),
    [show],
  );

  // The sheet belongs to the page it was opened on: another page (Back, a search result) closes it.
  useEffect(() => {
    setSheet((s) => (s && s.open && s.at !== pathname ? { ...s, open: false } : s));
  }, [pathname]);

  const close = (saved: boolean) => {
    setSheet((s) => (s ? { ...s, open: false } : s));
    if (!saved && sheet?.request.mode === 'new') sheet.request.onClose?.();
  };

  return (
    <RecordSheetContext.Provider value={api}>
      {children}
      {sheet ? <RecordSheet key={sheet.key} request={sheet.request} open={sheet.open} onClose={close} /> : null}
    </RecordSheetContext.Provider>
  );
}

export function useRecordSheet(): RecordSheetApi {
  const api = useContext(RecordSheetContext);
  if (!api) throw new Error('useRecordSheet() needs the RecordSheetProvider of the CRM shell');
  return api;
}
