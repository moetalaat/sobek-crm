// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert } from 'lucide-react';
import { useForm, type ControllerRenderProps, type Resolver } from 'react-hook-form';
import { MODULES, fieldsOf } from '@/lib/crmTypes';
import type { CrmRecord, Field, Labels, ModuleKey, Values } from '@/lib/crmTypes';
import { cn } from '@/lib/utils';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Form, FormField, FormItem, FormLabel, FormMessage, useFormField } from '@/components/ui/form';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { errorList, fieldErrors, jsonFetch } from '@/app/crm/lib/api';
import { composeValues, savedText } from '@/app/crm/lib/compose';
import { formDefaults, formSchema, toPayload } from '@/app/crm/lib/form-values';
import type { FormValues } from '@/app/crm/lib/form-values';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { useConfirm } from '@/app/crm/components/common/confirm';
import { notify } from '@/app/crm/components/common/notify';
import { FieldInput, type LookupLabel } from './field-input';

// C's new-company sheet as the one form for creating, editing and composing a record (checklist B8, C7, C14): every
// section of the module in order, its fields stacked. Save checks the required fields here and everything else on
// the server, whose errors show at the top and on their fields.

export type SheetRequest =
  | { mode: 'new'; module: ModuleKey; values?: Values; labels?: Labels; onClose?: () => void }
  | { mode: 'edit'; record: CrmRecord; labels: Labels }
  | { mode: 'compose'; values?: Values; labels?: Labels; onSaved?: () => void };

type Duplicate = { id: number; name: string; module: ModuleKey };
type Created = { record: CrmRecord; duplicates?: Duplicate[] };

/** What a request opens: the module, the sheet's title and the values the form starts from. */
function describe(r: SheetRequest): { module: ModuleKey; title: string; start: Values } {
  if (r.mode === 'edit') return { module: r.record.module, title: `Edit ${MODULES[r.record.module].single}`, start: r.record.data };
  if (r.mode === 'compose') return { module: 'messages', title: 'New message', start: composeValues(r.values ?? {}) };
  return { module: r.module, title: `New ${MODULES[r.module].single}`, start: r.values ?? {} };
}

/** The possible duplicates of a new record, for the banner on its page (C16). Blocked storage means no banner. */
function rememberDuplicates(id: number, duplicates: Duplicate[] | undefined) {
  if (!duplicates?.length) return;
  try {
    window.sessionStorage.setItem(`crm.dupes.${id}`, JSON.stringify(duplicates));
  } catch {
    // no banner
  }
}

/** A field's control, pointed at by its label and marked when the field has an error. */
function SheetControl({
  field,
  input,
  labels,
  onLabel,
}: {
  field: Field;
  input: ControllerRenderProps;
  labels: Labels;
  onLabel(id: number, label: LookupLabel): void;
}) {
  const { formItemId, error } = useFormField();
  return (
    <FieldInput
      ref={input.ref}
      id={formItemId}
      field={field}
      value={input.value}
      labels={labels}
      invalid={!!error}
      onChange={(value, label) => {
        if (label && typeof value === 'number') onLabel(value, label);
        input.onChange(value);
      }}
    />
  );
}

export function RecordSheet({
  request,
  open,
  onClose,
}: {
  request: SheetRequest;
  open: boolean;
  /** `saved`: closed by a save rather than left. */
  onClose(saved: boolean): void;
}) {
  const { module, title, start } = describe(request);
  const def = MODULES[module];
  const Icon = MODULE_ICONS[module];
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const creating = request.mode === 'new';

  const [initial] = useState(() => formDefaults(module, start));
  const resolver = useMemo(() => zodResolver(formSchema(module)) as unknown as Resolver<FormValues>, [module]);
  const form = useForm<FormValues>({ resolver, defaultValues: initial, mode: 'onSubmit' });
  const [labels, setLabels] = useState<Labels>(() => ({ ...request.labels }));
  const [alert, setAlert] = useState('');
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(false);
  const moreId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  // Set from the click until the save is over, so a double click saves once; kept once a save closed the sheet.
  const busy = useRef(false);
  // What the form held when it opened (or emptied for the next record), to tell whether leaving loses anything.
  const baseline = useRef(JSON.stringify(toPayload(module, initial)));

  const firstKey = def.sections[0].fields[0].key;
  // The sheet opens on its first field; compose on the subject, or on the body when the subject is filled in.
  const focusKey = request.mode !== 'compose' ? firstKey : String(initial.subject ?? '').trim() ? 'body' : 'subject';

  const changed = () => JSON.stringify(toPayload(module, form.getValues())) !== baseline.current;

  const leave = async () => {
    if (busy.current) return;
    if (changed() && !(await confirm({ title: 'Discard your changes?', action: 'Discard', destructive: true }))) return;
    onClose(false);
  };

  const fail = (errors: string[]) => {
    setAlert(errorList(errors) || "Couldn't save");
    const keys = new Set(fieldsOf(module).map((f) => f.key));
    for (const [key, message] of Object.entries(fieldErrors(errors))) {
      if (keys.has(key)) form.setError(key, { type: 'server', message });
    }
    viewport.current?.scrollTo({ top: 0 });
  };

  /** Create more: the next record starts empty. */
  const startOver = () => {
    const empty = formDefaults(module);
    form.reset(empty);
    baseline.current = JSON.stringify(toPayload(module, empty));
    viewport.current?.scrollTo({ top: 0 });
    form.setFocus(firstKey);
  };

  /** Saves and says whether the sheet stays open. */
  const submit = async (values: FormValues): Promise<boolean> => {
    setSaving(true);
    setAlert('');
    const data = toPayload(module, values);

    if (request.mode === 'edit') {
      const res = await jsonFetch(`/api/crm/records/${request.record.id}`, { method: 'PATCH', json: { data } });
      if (!res.ok) {
        fail(res.errors);
        return true;
      }
      notify.success('Saved');
      router.refresh();
      onClose(true);
      return false;
    }

    const res = await jsonFetch<Created>('/api/crm/records', { method: 'POST', json: { module, data } });
    if (!res.ok || !res.data?.record) {
      fail(res.errors);
      return true;
    }
    const { record, duplicates } = res.data;
    rememberDuplicates(record.id, duplicates);

    if (request.mode === 'compose') {
      notify.success(savedText(record.data.status));
      onClose(true);
      router.refresh();
      request.onSaved?.();
      return false;
    }

    notify.success(`${def.single} created`);
    if (more) {
      startOver();
      router.refresh();
      return true;
    }
    onClose(true);
    // From `/new` the record takes its place in the history, so Back doesn't open the form again. The refresh comes
    // after the navigation: a navigation drops a refresh still pending, and the lists and counts must catch up.
    const href = `/crm/${module}/${record.id}`;
    if (window.location.pathname === `/crm/${module}/new`) router.replace(href);
    else router.push(href);
    router.refresh();
    return false;
  };

  const save = () => {
    if (busy.current) return;
    busy.current = true;
    let stay = true;
    void form
      .handleSubmit(async (values) => {
        stay = await submit(values);
      })()
      .catch(() => setAlert("Couldn't save"))
      .finally(() => {
        setSaving(false);
        if (stay) busy.current = false;
      });
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) void leave();
        }}
      >
        <SheetContent
          aria-describedby={undefined}
          className="sm:w-[600px] sm:max-w-none inset-5 start-auto h-auto rounded-lg p-0 max-sm:inset-0 max-sm:w-full max-sm:rounded-none [&_[data-slot=sheet-close]]:top-4.5 [&_[data-slot=sheet-close]]:end-5"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            form.setFocus(focusKey);
          }}
          onInteractOutside={(e) => {
            // A toast's close button is no reason to leave.
            if (e.target instanceof Element && e.target.closest('[data-sonner-toaster]')) e.preventDefault();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
              e.preventDefault();
              save();
            }
          }}
        >
          <SheetHeader className="border-b py-3.5 px-5 border-border">
            <SheetTitle className="flex items-center gap-2.5">
              <Icon className="text-primary size-4" />
              {title}
            </SheetTitle>
          </SheetHeader>
          <SheetBody className="p-0 grow min-h-0">
            <ScrollArea viewportRef={viewport} className="h-full ps-3 pe-2 me-1">
              <Form {...form}>
                <form noValidate onSubmit={(e) => e.preventDefault()} className="space-y-8 px-2 pb-1">
                  {alert ? (
                    <Alert variant="destructive" appearance="light" size="sm">
                      <AlertIcon>
                        <CircleAlert />
                      </AlertIcon>
                      <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{alert}</AlertTitle>
                    </Alert>
                  ) : null}
                  {def.sections.map((section) => (
                    <section key={section.title} className="space-y-4">
                      <h3 className="text-[0.675rem] font-medium text-muted-foreground uppercase tracking-wide">
                        {section.title}
                      </h3>
                      <div className="space-y-6">
                        {section.fields.map((f) => (
                          <FormField
                            key={f.key}
                            name={f.key}
                            control={form.control}
                            render={({ field: input }) => (
                              <FormItem>
                                <FormLabel>
                                  {f.label}
                                  {f.required ? <span className="text-destructive">*</span> : null}
                                </FormLabel>
                                <SheetControl
                                  field={f}
                                  input={input}
                                  labels={labels}
                                  onLabel={(id, label) => setLabels((prev) => ({ ...prev, [id]: label }))}
                                />
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </form>
              </Form>
            </ScrollArea>
          </SheetBody>
          <SheetFooter
            className={cn(
              'flex flex-row items-center border-t py-3.5 px-5 border-border',
              creating ? 'not-only-of-type:justify-between' : 'justify-end',
            )}
          >
            {creating ? (
              <div className="flex items-center space-x-2">
                <Switch id={moreId} size="sm" checked={more} onCheckedChange={setMore} />
                <Label htmlFor={moreId} className="text-xs text-secondary-foreground">
                  Create more
                </Label>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => void leave()}>
                Cancel
              </Button>
              <Button type="button" disabled={saving} onClick={save}>
                Save
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {dialog}
    </>
  );
}
