// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ProviderMark } from '@/app/crm/components/chat/provider-menu';
import { notify } from '@/app/crm/components/common/notify';
import { errorText, jsonFetch } from '@/app/crm/lib/api';
import type { ProviderInfo } from '@/app/crm/lib/chat-state';
import { ANTHROPIC_MODELS } from '@/lib/agent/providers';

const EFFORT_LABELS: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high' };

type Change = { provider?: string; model?: { provider: string; id: string }; effort?: string; web?: boolean };

/** A provider's model (checklist E8): Anthropic's three in a list; the others typed, with the ids their key can use suggested. */
function ModelField({ p, onSave }: { p: ProviderInfo; onSave(id: string): Promise<boolean> }) {
  const [value, setValue] = useState(p.model);
  const [ids, setIds] = useState<string[] | null>(null);
  useEffect(() => setValue(p.model), [p.model]);

  if (p.id === 'anthropic') {
    const models = ANTHROPIC_MODELS.some((m) => m.id === value) ? ANTHROPIC_MODELS : [...ANTHROPIC_MODELS, { id: value, label: value }];
    return (
      <Select value={value} onValueChange={async (v) => {
          const before = value;
          setValue(v);
          if (!(await onSave(v))) setValue(before);
        }}>
        <SelectTrigger size="sm" className="w-52" aria-label={`${p.name} model`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const list = `models-${p.id}`;
  const commit = async () => {
    const id = value.trim();
    if (!id || id === p.model) return;
    // A refused save puts the typed text back to the saved model.
    if (!(await onSave(id))) setValue(p.model);
  };
  return (
    <>
      <Input
        value={value}
        list={list}
        aria-label={`${p.name} model`}
        className="h-7 w-52 text-xs"
        onChange={(e) => setValue(e.target.value)}
        onFocus={async () => {
          if (ids) return;
          const res = await jsonFetch<{ models: string[] }>(`/api/assistant/models?provider=${p.id}`);
          setIds(res.ok && res.data ? res.data.models : []);
        }}
        onBlur={() => void commit()}
        // Enter only blurs: the blur saves, once.
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <datalist id={list}>
        {(ids ?? []).map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </>
  );
}

/** Assistant settings (checklist E8). Each change shows at once, then saves; a refused one puts the screen back. */
export function AssistantSettings({
  providers,
  provider,
  effort,
  efforts,
  web,
}: {
  providers: ProviderInfo[];
  provider: string;
  effort: string;
  efforts: readonly string[];
  web: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState({ provider, effort, web });

  /** Saves one change; false when it was refused (the screen is put back). */
  async function put(change: Change, message?: string): Promise<boolean> {
    const before = s;
    setS({
      provider: change.provider ?? s.provider,
      effort: change.effort ?? s.effort,
      web: change.web ?? s.web,
    });
    const res = await jsonFetch('/api/settings', { method: 'POST', json: { assistant: change } });
    if (!res.ok) {
      setS(before);
      notify.error(errorText(res.errors, "Couldn't save"));
      return false;
    }
    if (message) notify.success(message);
    router.refresh();
    return true;
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Providers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {providers.map((p) => (
              <li key={p.id} data-provider={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 text-sm">
                <span className={`flex min-w-32 items-center gap-2 ${p.keyed ? '' : 'opacity-50'}`}>
                  <ProviderMark provider={p} className="size-4.5" />
                  <span className="font-medium">{p.name}</span>
                </span>
                {p.keyed ? (
                  <ModelField p={p} onSave={(id) => put({ model: { provider: p.id, id } }, 'Model saved')} />
                ) : (
                  <span className="flex items-center gap-3 text-muted-foreground">
                    <code className="rounded bg-muted px-1 py-0.5 text-xs opacity-70">{p.env}</code>
                    <a className="underline" href={p.keysUrl} target="_blank" rel="noreferrer">
                      Get a key
                    </a>
                  </span>
                )}
                {p.keyed ? (
                  s.provider === p.id ? (
                    <span className="ms-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <Check className="size-4" />
                      In use
                    </span>
                  ) : (
                    <Button variant="outline" size="sm" className="ms-auto" onClick={() => void put({ provider: p.id })}>
                      Use
                    </Button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Label htmlFor="assistant-effort" className="w-36">
              Effort (Anthropic)
            </Label>
            <Select value={s.effort} onValueChange={(v) => void put({ effort: v })}>
              <SelectTrigger id="assistant-effort" size="sm" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {efforts.map((e) => (
                  <SelectItem key={e} value={e}>
                    {EFFORT_LABELS[e]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2.5">
            <Checkbox id="assistant-web" checked={s.web} onCheckedChange={(v) => void put({ web: v === true })} />
            <Label htmlFor="assistant-web">Web access (search and page reading)</Label>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
