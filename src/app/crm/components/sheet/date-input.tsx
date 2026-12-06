// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState, type Ref } from 'react';
import { format } from 'date-fns';
import { CalendarIcon, X } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { fmtDate } from '@/lib/crmTypes';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// The date picker of C's create-shipping-label sheet: a button showing the date ("Dec 4") or "Pick a date", the
// calendar in a popover, and a clear button. The value is 'YYYY-MM-DD', '' for none. The button is the trigger, so
// the focus comes back to it once a day is picked; the calendar lines up with the whole box, clear button included.

/** 'YYYY-MM-DD' as that day in local time, else undefined. */
function parse(value: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function DateInput({
  value,
  onChange,
  id,
  invalid,
  autoFocus,
  disabled,
  ref,
}: {
  value: string;
  onChange(value: string): void;
  id?: string;
  invalid?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const date = parse(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Anchor asChild>
        <div className="relative w-full">
          <PopoverTrigger asChild>
            <Button
              ref={ref}
              id={id}
              type="button"
              variant="outline"
              mode="input"
              placeholder={!date}
              aria-invalid={invalid || undefined}
              autoFocus={autoFocus}
              disabled={disabled}
              className="w-full"
            >
              <CalendarIcon />
              <span className="truncate">{date ? fmtDate(value) : 'Pick a date'}</span>
            </Button>
          </PopoverTrigger>
          {date && !disabled ? (
            <Button
              type="button"
              variant="dim"
              size="sm"
              mode="icon"
              aria-label="Clear the date"
              className="absolute top-1/2 end-0.5 -translate-y-1/2"
              onClick={() => onChange('')}
            >
              <X />
            </Button>
          ) : null}
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          autoFocus
          onSelect={(d) => {
            onChange(d ? format(d, 'yyyy-MM-dd') : '');
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
