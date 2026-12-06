// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { X } from 'lucide-react';
import { MODULES } from '@/lib/crmTypes';
import type { ModuleKey } from '@/lib/crmTypes';
import { Badge, BadgeButton } from '@/components/ui/badge';
import { Button, ButtonArrow } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { jsonFetch } from '@/app/crm/lib/api';
import { createLatest } from '@/app/crm/lib/latest';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import type { Hit } from '@/app/crm/lib/search';

/**
 * A lookup field (C new-task-sheet's combobox): the record as a chip (module icon, name, ✕) or "Search <modules>",
 * and a search of the modules it can point at, 150 ms after the last key. `module` is the set record's module, for
 * its icon; a pick hands back the record's name and module too.
 */
export function LookupPicker({
  to,
  value,
  label,
  module,
  onChange,
  id,
  invalid,
  autoFocus,
  ref,
}: {
  to: ModuleKey[];
  value: number | null;
  label?: string;
  module?: ModuleKey;
  onChange(id: number | null, label?: string, module?: ModuleKey): void;
  id?: string;
  invalid?: boolean;
  autoFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  // The hits and the text they answer, so "No matches" waits for the answer.
  const [found, setFound] = useState<{ q: string; hits: Hit[] }>({ q: '', hits: [] });
  const latest = useRef(createLatest());
  const what = `Search ${to.map((m) => MODULES[m].name.toLowerCase()).join(', ')}`;
  const modules = to.join(',');

  useEffect(() => {
    if (!open) return;
    const ticket = latest.current.next();
    const timer = setTimeout(async () => {
      const res = await jsonFetch<Hit[]>(`/api/crm/search?q=${encodeURIComponent(q || ' ')}&modules=${modules}`);
      if (!latest.current.isLatest(ticket)) return;
      setFound({ q, hits: res.ok && Array.isArray(res.data) ? res.data.slice(0, 12) : [] });
    }, 150);
    return () => clearTimeout(timer);
  }, [open, q, modules]);

  // Closing forgets the search, and a reply still on its way.
  const show = (next: boolean) => {
    setOpen(next);
    if (next) return;
    latest.current.next();
    setQ('');
    setFound({ q: '', hits: [] });
  };

  const pick = (hit: Hit) => {
    onChange(hit.id, hit.name, hit.module);
    show(false);
  };

  const Icon = MODULE_ICONS[module ?? to[0]];

  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          mode="input"
          placeholder={value === null}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus}
          className="w-full"
          onKeyDown={(e) => {
            // The chip's ✕ takes no focus, so the keyboard clears it here.
            if (value !== null && (e.key === 'Backspace' || e.key === 'Delete')) {
              e.preventDefault();
              onChange(null);
            }
          }}
        >
          {value !== null ? (
            <Badge variant="outline" className="min-w-0 gap-1.5 pe-1">
              <Icon className="text-muted-foreground" />
              <span className="truncate font-medium">{label ?? `#${value}`}</span>
              <BadgeButton
                aria-label="Clear"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(null);
                }}
              >
                <X />
              </BadgeButton>
            </Badge>
          ) : (
            <span className="truncate">{what}</span>
          )}
          <ButtonArrow />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command shouldFilter={false} label={what}>
          <CommandInput placeholder={what} value={q} onValueChange={setQ} />
          <CommandList>
            <CommandEmpty>{found.q.trim() ? 'No matches' : 'Type to search'}</CommandEmpty>
            {found.hits.length ? (
              <CommandGroup>
                {found.hits.map((hit) => {
                  const HitIcon = MODULE_ICONS[hit.module];
                  return (
                    <CommandItem key={hit.id} value={String(hit.id)} onSelect={() => pick(hit)}>
                      <HitIcon className="text-muted-foreground" />
                      <span className="truncate">{hit.name}</span>
                      {hit.sub ? <span className="ms-auto truncate text-xs text-muted-foreground">{hit.sub}</span> : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
