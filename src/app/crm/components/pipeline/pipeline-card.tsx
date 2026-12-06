// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import type { KeyboardEvent, MouseEvent } from 'react';
import Link from 'next/link';
import { Lightbulb, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { splitTags } from '@/lib/crmTypes';
import { pillFor } from '@/app/crm/lib/pipeline';
import type { PipeCard } from '@/app/crm/lib/pipeline';
import { ChannelIcons } from '@/app/crm/components/common/channel-icons';

// A lead's card on the board (checklist D1), in C app/todo/all-tasks/task-card.tsx's look. It is a link to the lead's
// page: a left click (Alt too) opens the sheet instead, and Ctrl, Cmd, Shift or a middle click follow the link.

// Enter opens the sheet (the link's click, below) and stays away from the handle around the card, where Space picks
// the card up.
const enterOpens = (e: KeyboardEvent) => {
  if (e.key === 'Enter') e.stopPropagation();
};

export function PipelineCard({ card, onOpen }: { card: PipeCard; onOpen(id: number): void }) {
  const tags = splitTags(card.tags);
  const place = [card.niche, card.city].filter(Boolean).join(' · ');
  const pill = pillFor(card);
  const click = (e: MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    onOpen(card.id);
  };
  return (
    // A finger resting on the card picks it up, so a phone mustn't take that hold to select text or preview the link.
    <Link
      href={`/crm/leads/${card.id}`}
      onClick={click}
      onKeyDown={enterOpens}
      className="block select-none [-webkit-touch-callout:none] rounded-md border bg-card p-3 shadow-xs outline-hidden focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
    >
      <div className="flex flex-col gap-2.5">
        <span className="line-clamp-1 font-medium text-sm">{card.name || '—'}</span>
        {place ? <p className="text-muted-foreground text-xs line-clamp-1">{place}</p> : null}
        <ChannelIcons data={card.channels} />
        {tags.length ? (
          <div className="flex flex-wrap gap-1">
            {tags.map((t) => (
              <Badge key={t} variant="outline" size="sm" className="max-w-full">
                <span className="truncate">{t}</span>
              </Badge>
            ))}
          </div>
        ) : null}
        {card.offerings.length ? <p className="text-xs line-clamp-2">{card.offerings.join(', ')}</p> : null}
        <div className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            {card.rating != null ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Star className="size-3 fill-current" />
                {card.rating.toFixed(1)}
                {card.reviews != null ? ` (${card.reviews})` : ''}
              </span>
            ) : null}
            {card.findings ? (
              <span className="inline-flex items-center gap-1" title="Research findings">
                <Lightbulb className="size-3" />
                {card.findings}
              </span>
            ) : null}
          </div>
          {pill ? (
            <Badge
              variant={pill === 'Replied' ? 'success' : pill === 'Sent' ? 'primary' : 'secondary'}
              appearance="light"
              size="sm"
              title={pill === 'Draft ready' ? 'A message is drafted and waiting for you' : undefined}
            >
              {pill}
            </Badge>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
