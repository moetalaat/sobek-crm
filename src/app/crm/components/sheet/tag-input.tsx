// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useState, type Ref } from 'react';
import { Plus, X } from 'lucide-react';
import { LEAD_TAGS, joinTags, splitTags } from '@/lib/crmTypes';
import { Badge, BadgeButton } from '@/components/ui/badge';
import { Button, ButtonArrow } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { jsonFetch } from '@/app/crm/lib/api';

const lower = (s: string) => s.toLowerCase();

/**
 * A lead's tags (checklist B8, D6) in C new-task-sheet's chip combobox: chips with ✕, then a menu of the known tags
 * (`/api/crm/tags`, the suggested ones when that fails) that aren't used yet. Enter adds what is typed: the known tag
 * it names comes first, else `Add "<text>"`; the arrows pick a suggestion instead. "," adds too, Backspace in the
 * empty box removes the last tag and Escape closes only the menu. Tags are de-duplicated case-insensitively, in the
 * suggested spelling, at most 40 characters.
 */
export function TagInput({
  value,
  onChange,
  id,
  invalid,
  autoFocus,
  ref,
}: {
  value: string[];
  onChange(tags: string[]): void;
  id?: string;
  invalid?: boolean;
  autoFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [known, setKnown] = useState<string[]>(LEAD_TAGS);

  useEffect(() => {
    let live = true;
    void jsonFetch<{ tags: string[] }>('/api/crm/tags').then((res) => {
      if (live && res.ok && Array.isArray(res.data?.tags)) setKnown(res.data.tags);
    });
    return () => {
      live = false;
    };
  }, []);

  const typed = text.trim();
  const used = (t: string) => value.some((v) => lower(v) === lower(t));
  const added = typed !== '' && used(typed);
  // The known tag the text names, in its known spelling.
  const exact = typed && !added ? known.find((k) => lower(k) === lower(typed)) : undefined;
  const others = added
    ? []
    : known.filter((k) => lower(k) !== lower(typed) && !used(k) && lower(k).includes(lower(typed)));
  const suggestions = [...(exact ? [exact] : []), ...others].slice(0, 12);
  const addTyped = typed !== '' && !added && !exact;

  const add = (tag: string) => {
    if (tag.trim()) onChange(splitTags(joinTags([...value, tag])));
    setText('');
  };
  const remove = (tag: string) => onChange(value.filter((v) => v !== tag));

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setText('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          mode="input"
          autoHeight
          placeholder={!value.length}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus}
          className="w-full py-1"
        >
          {value.length ? (
            <span className="flex min-w-0 flex-wrap gap-1">
              {value.map((tag) => (
                <Badge key={tag} variant="outline" className="max-w-full gap-1 pe-1">
                  <span className="truncate">{tag}</span>
                  <BadgeButton
                    aria-label={`Remove ${tag}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(tag);
                    }}
                  >
                    <X />
                  </BadgeButton>
                </Badge>
              ))}
            </span>
          ) : (
            <span>Add a tag</span>
          )}
          <ButtonArrow />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command shouldFilter={false} label="Add a tag">
          <CommandInput
            placeholder="Add a tag"
            maxLength={40}
            value={text}
            onValueChange={setText}
            onKeyDown={(e) => {
              if (e.key === ',') {
                e.preventDefault();
                if (typed) add(exact ?? typed);
              } else if (e.key === 'Backspace' && text === '' && value.length) {
                e.preventDefault();
                onChange(value.slice(0, -1));
              }
            }}
          />
          <CommandList>
            <CommandEmpty>{added ? 'Already added' : 'Type a new tag'}</CommandEmpty>
            {addTyped || suggestions.length ? (
              <CommandGroup>
                {addTyped ? (
                  <CommandItem value={`add:${typed}`} onSelect={() => add(typed)}>
                    <Plus className="text-muted-foreground" />
                    <span className="truncate">Add &quot;{typed}&quot;</span>
                  </CommandItem>
                ) : null}
                {suggestions.map((tag) => (
                  <CommandItem key={tag} value={`tag:${tag}`} onSelect={() => add(tag)}>
                    <span className="truncate">{tag}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
