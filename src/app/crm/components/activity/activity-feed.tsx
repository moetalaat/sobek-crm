// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronDown } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { initials } from '@/lib/crmTypes';
import { fmtTime } from '@/app/crm/lib/time';
import type { FeedEntry } from '@/app/crm/lib/activity';
import { useTimeZone } from '@/app/crm/components/common/time-zone';

type Group = { label: string; items: FeedEntry[] };

/** Day groups of activity entries: a vertical line, an avatar per entry, the text and time, and the detail in a card.
 *  groups is what groupByDay(entries, (e) => e.at, now, zone) returns. The agent prop is part of the contract; Metronic's activity look has no styling for it, so the agent reads by name like any other actor. */
export function ActivityFeed({ groups, owner }: { groups: Group[]; owner: string; agent: string }) {
  const zone = useTimeZone();
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  return (
    <div className="w-full px-2 sm:px-0">
      {groups.map((group, g) => {
        const open = !closed[group.label];
        return (
          <div key={group.label} className="relative mb-10 last:mb-0">
            <button
              className="flex items-center justify-between w-full gap-0.5 cursor-pointer text-xs font-medium text-muted-foreground mb-5 focus:outline-none select-none"
              onClick={() => setClosed((prev) => ({ ...prev, [group.label]: open }))}
              aria-expanded={open}
              aria-controls={`feed-group-${g}`}
              type="button"
            >
              <div className="flex items-center gap-2 shrink-0">
                <CalendarClock className="size-4 z-10" />
                {group.label}
              </div>
              <Separator className="flex-1 mx-0.5" />
              <span className={`transition-transform ${open ? '' : '-rotate-90'}`}>
                <ChevronDown className="size-4" />
              </span>
            </button>

            <div id={`feed-group-${g}`} className={`${open ? 'block' : 'hidden'} relative`}>
              {group.items.map((e, i) => {
                const isLast = i === group.items.length - 1;
                const mine = e.actor === owner;
                const who = mine ? 'You' : e.actor;
                const Icon = e.icon;
                const LinkIcon = e.link?.icon;
                return (
                  <div key={e.id} className="relative mb-5 last:mb-0">
                    {!isLast && <div className="absolute left-3 top-6 -bottom-5 w-px bg-border" />}
                    <div className="flex justify-between gap-3 w-full">
                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-center gap-2 flex-wrap relative">
                          <Avatar className="size-6 relative rounded-full border-2 border-background">
                            <AvatarFallback
                              className={mine ? 'bg-primary text-primary-foreground text-[10px]' : 'text-[10px]'}
                            >
                              {e.actor ? initials(e.actor) : <Icon className="size-3.5 text-muted-foreground" />}
                            </AvatarFallback>
                          </Avatar>
                          {who ? <span className="font-medium text-sm">{who}</span> : null}
                          <span className="text-muted-foreground text-sm">{e.text}</span>
                          {e.link ? (
                            e.deleted ? (
                              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground" title="Deleted">
                                {LinkIcon ? <LinkIcon className="size-3.5" /> : null}
                                {e.link.label}
                              </span>
                            ) : (
                              <Link href={e.link.href} className="inline-flex items-center gap-1 hover:underline text-primary text-sm">
                                {LinkIcon ? <LinkIcon className="size-3.5" /> : null}
                                {e.link.label}
                              </Link>
                            )
                          ) : null}
                        </div>
                        {e.detail ? (
                          <Card className="shadow-none px-2.5 py-2 ml-8 mt-2">
                            <div className="flex gap-2">
                              <Icon className="size-4 mt-0.5 shrink-0 text-muted-foreground" />
                              <span className="text-xs text-secondary-foreground whitespace-pre-wrap break-words">{e.detail}</span>
                            </div>
                          </Card>
                        ) : null}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 whitespace-nowrap tabular-nums">{fmtTime(e.at, zone)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
