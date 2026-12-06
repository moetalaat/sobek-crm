// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useDndMonitor } from '@dnd-kit/core';
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
} from '@/components/ui/kanban';
import type { KanbanMoveEvent } from '@/components/ui/kanban';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { BoardColumn } from '@/app/crm/lib/board';
import { notify } from './notify';

// A board of columns and cards (C app/todo/all-tasks: page.tsx's Kanban and overlay, task-column.tsx's columns),
// for the module lists and the pipeline. A card moves between columns, never within one. On a drop `refuse` may say
// no first; otherwise the card moves at once and `onMove` saves it. A refusal or a failed save puts the card back
// and shows the reason.

export type BoardViewProps = {
  columns: BoardColumn[];
  /** A column's head; its `ids` are the cards it shows now. */
  head(column: BoardColumn): ReactNode;
  card(id: number): ReactNode;
  /** Why a card can't go to a column, or null when it can. Asked while dragging and before a move. */
  refuse?(id: number, to: string | null): string | null;
  /** Saves a move; resolves to an error text, or null once saved. */
  onMove(id: number, to: string | null): Promise<string | null>;
};

type Items = Record<string, string[]>;
type Drag = { item: string; over: string | null };

// Column keys and card keys share dnd-kit's id space: columns by value ("None" by NONE), cards as "card-<id>".
const NONE = '__none__';
const keyOf = (value: string | null) => value ?? NONE;
const valueOf = (key: string) => (key === NONE ? null : key);
const itemOf = (id: number) => `card-${id}`;
const idOf = (item: string) => Number(item.slice('card-'.length));
const same = (item: string) => item;

const toItems = (columns: BoardColumn[]): Items => Object.fromEntries(columns.map((c) => [keyOf(c.value), c.ids.map(itemOf)]));

const columnOf = (items: Items, item: string) => Object.keys(items).find((key) => items[key].includes(item)) ?? null;

/** The items with `item` taken out of its column and put in `to` at `index`. */
function moved(items: Items, item: string, to: string, index: number): Items {
  const next: Items = {};
  for (const [key, list] of Object.entries(items)) next[key] = list.filter((x) => x !== item);
  const list = next[to] ?? [];
  list.splice(Math.max(0, Math.min(index, list.length)), 0, item);
  next[to] = list;
  return next;
}

// A drag that ends where it started would also click the card's link, past dnd-kit's own guard (it stops the click
// but leaves the link's default), so the click right after a drag is dropped.
const swallow = (e: MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

/** Reports the dragged card and the column or card under it; must sit inside the Kanban. */
function DragWatch({ onDrag }: { onDrag(drag: Drag | null): void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      window.removeEventListener('click', swallow, true);
    },
    [],
  );
  const end = () => {
    onDrag(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => window.removeEventListener('click', swallow, true), 50);
  };
  useDndMonitor({
    onDragStart(e) {
      clearTimeout(timer.current);
      window.addEventListener('click', swallow, true);
      onDrag({ item: String(e.active.id), over: null });
    },
    onDragOver(e) {
      onDrag({ item: String(e.active.id), over: e.over ? String(e.over.id) : null });
    },
    onDragEnd: end,
    onDragCancel: end,
  });
  return null;
}

export function BoardView({ columns, head, card, refuse, onMove }: BoardViewProps) {
  // The cards as shown: the server's columns, plus moves still saving. New columns from the server replace them.
  const [local, setLocal] = useState(() => ({ from: columns, items: toItems(columns) }));
  let items = local.items;
  if (local.from !== columns) {
    items = toItems(columns);
    setLocal({ from: columns, items });
  }
  const [drag, setDrag] = useState<Drag | null>(null);

  const dragFrom = drag ? columnOf(items, drag.item) : null;
  const dragOver = drag?.over ? (drag.over in items ? drag.over : columnOf(items, drag.over)) : null;
  const refused = (key: string) => !!drag && key !== dragFrom && !!refuse?.(idOf(drag.item), valueOf(key));

  const move = ({ event, activeContainer: from, overContainer: to, overIndex }: KanbanMoveEvent) => {
    if (from === to) return;
    const item = String(event.active.id);
    const id = idOf(item);
    const value = valueOf(to);
    const reason = refuse?.(id, value);
    if (reason) {
      notify.error(reason);
      return;
    }
    const back = items[from].indexOf(item);
    setLocal((l) => ({ ...l, items: moved(l.items, item, to, overIndex) }));
    onMove(id, value)
      .catch(() => "Couldn't move it")
      .then((error) => {
        if (!error) return;
        setLocal((l) => ({ ...l, items: moved(l.items, item, from, back) }));
        notify.error(error);
      });
  };

  return (
    // A grid, as CardTable is, so the board scrolls inside its box and never widens the page.
    <Kanban
      className="grid"
      value={items}
      onValueChange={(next) => setLocal((l) => ({ ...l, items: next }))}
      getItemValue={same}
      onMove={move}
    >
      <DragWatch onDrag={setDrag} />
      <ScrollArea>
        <KanbanBoard className="grid-flow-col auto-cols-[16rem] sm:grid-cols-none w-max p-4">
          {columns.map((column) => {
            const key = keyOf(column.value);
            const shown = items[key] ?? [];
            const no = refused(key);
            return (
              <KanbanColumn
                key={key}
                value={key}
                className={cn(
                  'rounded-md border bg-card p-2.5 shadow-xs transition-colors',
                  no && 'opacity-50',
                  !no && dragOver === key && key !== dragFrom && 'bg-accent',
                )}
              >
                <div className="mb-2.5">{head({ ...column, ids: shown.map(idOf) })}</div>
                <KanbanColumnContent value={key} className="flex flex-col gap-2.5 p-0.5">
                  {shown.map((item) => (
                    <KanbanItem key={item} value={item}>
                      <KanbanItemHandle>{card(idOf(item))}</KanbanItemHandle>
                    </KanbanItem>
                  ))}
                </KanbanColumnContent>
              </KanbanColumn>
            );
          })}
        </KanbanBoard>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
      <KanbanOverlay>{({ value }) => card(idOf(String(value)))}</KanbanOverlay>
    </Kanban>
  );
}
