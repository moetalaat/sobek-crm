'use client';

import Link from 'next/link';
import { MODULES } from '@/lib/crmTypes';
import type { ModuleKey } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import {
  AccordionMenu,
  AccordionMenuGroup,
  AccordionMenuItem,
  AccordionMenuLabel,
} from '@/components/ui/accordion-menu';
import { SearchResultsItem } from './types';

export function SearchResults({
  groups,
  onPick,
}: {
  groups: { module: ModuleKey; hits: SearchResultsItem[] }[];
  onPick?: () => void;
}) {
  return (
    <AccordionMenu
      type="single"
      collapsible
      classNames={{
        separator: '-mx-2 mb-2.5',
      }}
    >
      {groups.map((group) => {
        const Icon = MODULE_ICONS[group.module];
        return (
          <AccordionMenuGroup key={group.module}>
            <AccordionMenuLabel className="mx-2">
              {MODULES[group.module].name}
            </AccordionMenuLabel>
            <div className="grid gap-2 m-2 mt-0 grow">
              {group.hits.map((item) => (
                <AccordionMenuItem
                  key={`${item.module}-${item.id}`}
                  value={`${item.module}-${item.id}`}
                  asChild
                >
                  <div tabIndex={0} className="flex grow items-center gap-2 w-full">
                    {/* The link is the item's first child: Enter on the focused item clicks it. */}
                    <Link
                      href={`/crm/${item.module}/${item.id}`}
                      onClick={onPick}
                      className="flex grow items-center gap-2.5 min-w-0"
                    >
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-mono mb-px truncate">
                          {item.name}
                        </span>
                        <span className="text-sm font-normal text-muted-foreground truncate">
                          {item.sub || MODULES[item.module].single}
                        </span>
                      </span>
                    </Link>
                  </div>
                </AccordionMenuItem>
              ))}
            </div>
          </AccordionMenuGroup>
        );
      })}
    </AccordionMenu>
  );
}
