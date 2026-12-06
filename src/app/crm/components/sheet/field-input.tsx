// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { BRAND } from '@/brand';
import { splitTags } from '@/lib/crmTypes';
import type { Field, Labels, ModuleKey } from '@/lib/crmTypes';
import { Input, InputAddon, InputGroup } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { FormValue } from '@/app/crm/lib/form-values';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { DateInput } from './date-input';
import { LookupPicker } from './lookup-picker';
import { TagInput } from './tag-input';

// The editor for each field type (checklist B10). Values are the form's (lib/form-values.ts): text for most types,
// '' for empty; a list for tags; an id or null for a lookup, which hands back the picked record's name and module.

/** A select item can't have the value ''; this one stands for None. */
const NONE = '__none__';
const INPUT_TYPES: Partial<Record<Field['type'], string>> = { text: 'text', email: 'email', phone: 'tel', url: 'url' };

export type LookupLabel = { name: string; module: ModuleKey };

type FieldInputProps = {
  field: Field;
  value: FormValue;
  onChange(value: FormValue, label?: LookupLabel): void;
  labels: Labels;
  invalid?: boolean;
  autoFocus?: boolean;
  /** The id the field's label points at. */
  id?: string;
  /** The control to focus, for the form's "focus the first error". */
  ref?: (el: HTMLElement | null) => void;
};

/** 'YYYY-MM-DDTHH:mm' as a date and a time; a picked date starts at 09:00 and a cleared time is 00:00. */
function DateTimeInput({ field, value, onChange, invalid, autoFocus, id, ref }: FieldInputProps & { value: string }) {
  const [date = '', time = ''] = value.split('T');
  return (
    <div className="flex gap-2.5">
      <div className="min-w-0 grow">
        <DateInput
          ref={ref}
          id={id}
          value={date}
          invalid={invalid}
          autoFocus={autoFocus}
          onChange={(d) => onChange(d ? `${d}T${time || '09:00'}` : '')}
        />
      </div>
      <Input
        type="time"
        aria-label={`${field.label} time`}
        aria-invalid={invalid || undefined}
        className="w-32 shrink-0"
        value={time}
        disabled={!date}
        onChange={(e) => onChange(`${date}T${e.target.value || '00:00'}`)}
      />
    </div>
  );
}

export function FieldInput(props: FieldInputProps) {
  const { field, value, onChange, labels, invalid, autoFocus, id, ref } = props;
  const text = value === null || value === undefined ? '' : Array.isArray(value) ? value.join(', ') : String(value);
  const aria = { 'aria-invalid': invalid || undefined };

  switch (field.type) {
    case 'select': {
      const options = field.options ?? [];
      // A value from before the options changed still shows.
      const other = text && !options.some((o) => o.v === text) ? text : null;
      return (
        <Select value={text} onValueChange={(v) => onChange(v === NONE ? null : v)}>
          <SelectTrigger ref={ref} id={id} autoFocus={autoFocus} {...aria}>
            <SelectValue placeholder="None" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>
              <span className="text-muted-foreground">None</span>
            </SelectItem>
            {options.map((o) => (
              <SelectItem key={o.v} value={o.v}>
                <span className="flex items-center gap-2">
                  <OptionDot color={o.c} />
                  {o.v}
                </span>
              </SelectItem>
            ))}
            {other ? <SelectItem value={other}>{other}</SelectItem> : null}
          </SelectContent>
        </Select>
      );
    }
    case 'date':
      return <DateInput ref={ref} id={id} value={text} invalid={invalid} autoFocus={autoFocus} onChange={onChange} />;
    case 'datetime':
      return <DateTimeInput {...props} value={text} />;
    case 'number':
      return (
        <Input
          ref={ref}
          id={id}
          type="number"
          step="any"
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      );
    case 'currency':
      return (
        <InputGroup>
          <InputAddon>{BRAND.currency}</InputAddon>
          <Input
            ref={ref}
            id={id}
            type="number"
            step="any"
            autoComplete="off"
            autoFocus={autoFocus}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            {...aria}
          />
        </InputGroup>
      );
    case 'textarea':
      return (
        <Textarea
          ref={ref}
          id={id}
          rows={field.key === 'body' ? 10 : 4}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      );
    case 'lookup': {
      const picked = typeof value === 'number' ? value : null;
      return (
        <LookupPicker
          ref={ref}
          id={id}
          to={field.to ?? []}
          value={picked}
          label={picked !== null ? labels[picked]?.name : undefined}
          module={picked !== null ? labels[picked]?.module : undefined}
          invalid={invalid}
          autoFocus={autoFocus}
          onChange={(next, name, module) => onChange(next, next !== null && name && module ? { name, module } : undefined)}
        />
      );
    }
    case 'tags':
      return (
        <TagInput
          ref={ref}
          id={id}
          value={Array.isArray(value) ? value : splitTags(value)}
          invalid={invalid}
          autoFocus={autoFocus}
          onChange={onChange}
        />
      );
    default:
      return (
        <Input
          ref={ref}
          id={id}
          type={INPUT_TYPES[field.type] ?? 'text'}
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      );
  }
}
