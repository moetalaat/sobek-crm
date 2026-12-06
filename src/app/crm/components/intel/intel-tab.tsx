// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, ExternalLink, FileDown, LoaderCircle, RefreshCw, Settings2 } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { CrmRecord } from '@/lib/crmTypes';
import type { Analysis } from '@/lib/intel/types';
import { ago } from '@/app/crm/lib/activity';
import { errorList, errorText, jsonFetch } from '@/app/crm/lib/api';
import { searchList } from '@/app/crm/lib/intel';
import { notify } from '@/app/crm/components/common/notify';
import { useTimeZone } from '@/app/crm/components/common/time-zone';
import { AnalysisForm, type FormValues } from './analysis-form';
import { FixesCard } from './fixes-card';
import { RivalsTable } from './rivals-table';
import { SearchesTable } from './searches-table';
import { SiteCard } from './site-card';

// The Intel tab (checklist D9): the record's analysis against its local competitors. It loads on mount and again every
// 5 s while checks are running. With the form open, the form replaces the head and the tables.

const POLL_MS = 5000;

/** The record's own niche and town, until an analysis has its own. */
function defaults(record: CrmRecord): FormValues {
  const { industry, city, country } = record.data;
  return {
    niche: String(industry ?? ''),
    location: [city, country].filter(Boolean).join(', '),
    keywords: '',
  };
}

export function IntelTab({ record, onSaved }: { record: CrmRecord; onSaved(): void }) {
  const tz = useTimeZone();
  const url = `/api/intel/analysis/${record.id}`;
  // undefined until the first reply; null when the record has no analysis.
  const [analysis, setAnalysis] = useState<Analysis | null | undefined>(undefined);
  // When the last reply came (the browser's clock), for "Updated <ago>".
  const [nowAt, setNowAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<FormValues>(() => defaults(record));
  const [seen, setSeen] = useState<number | null>(null);
  const [busy, setBusy] = useState<'run' | 'save' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const alive = useRef(true);

  // The fields take the analysis's own when it is a new one.
  if (analysis && analysis.startedAt !== seen) {
    setSeen(analysis.startedAt);
    setValues({ niche: analysis.niche, location: analysis.location, keywords: analysis.keywords.join('\n') });
  }

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const res = await jsonFetch<Analysis | null>(url);
    inFlight.current = false;
    // A failed read keeps what is shown.
    if (!alive.current || !res.ok) return;
    setAnalysis(res.data ?? null);
    setNowAt(Date.now());
  }, [url]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const polling = (analysis?.pending ?? 0) > 0;
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [polling, load]);

  const formShown = analysis === null || open;

  /** Starts (or, with `force`, collects again) the analysis with the form's fields. */
  const run = async (force: boolean) => {
    if (busy) return;
    setBusy('run');
    setFormError(null);
    const keywords = searchList(values.keywords);
    const res = await jsonFetch<Analysis>(url, {
      method: 'POST',
      json: { niche: values.niche, location: values.location, ...(keywords.length ? { keywords } : {}), ...(force ? { force: true } : {}) },
    });
    if (!alive.current) return;
    setBusy(null);
    if (!res.ok || !res.data) {
      const text = errorList(res.errors) || "Couldn't start the analysis";
      if (formShown) setFormError(text);
      else notify.error(errorText(res.errors, text));
      return;
    }
    setAnalysis(res.data);
    setNowAt(Date.now());
    setOpen(false);
  };

  const save = async () => {
    if (busy) return;
    setBusy('save');
    const res = await jsonFetch<{ file: unknown }>(`/api/intel/report/${record.id}`, { method: 'POST' });
    if (!alive.current) return;
    setBusy(null);
    if (!res.ok) {
      notify.error(errorText(res.errors, "Couldn't save the report"));
      return;
    }
    notify.success('Report saved to the Offering');
    onSaved();
  };

  if (analysis === undefined) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading the analysis">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (formShown) {
    return (
      <AnalysisForm
        values={values}
        onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
        hasAnalysis={analysis !== null}
        busy={busy === 'run'}
        error={formError}
        onRun={() => void run(analysis !== null)}
        onCancel={() => {
          setOpen(false);
          setFormError(null);
        }}
      />
    );
  }

  const { pending, errors, self, rivals, rows, fixes } = analysis;
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-mono [overflow-wrap:anywhere]">
              {analysis.niche} in {analysis.location}
            </h2>
            <p className="text-xs text-muted-foreground">
              {pending > 0
                ? `${pending} check${pending === 1 ? '' : 's'} running`
                : analysis.updatedAt
                  ? `Updated ${ago(analysis.updatedAt, nowAt, tz)}`
                  : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              <Settings2 />
              Settings
            </Button>
            <Button size="sm" variant="outline" title="Collect everything again" disabled={busy !== null || pending > 0} onClick={() => void run(true)}>
              {busy === 'run' ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              Refresh
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={`/api/intel/report/${record.id}`} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Open report
              </a>
            </Button>
            <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void save()}>
              {busy === 'save' ? <LoaderCircle className="animate-spin" /> : <FileDown />}
              Save to Offering
            </Button>
          </div>
        </CardContent>
      </Card>

      {pending > 0 ? (
        <Alert variant="info" appearance="light" size="sm">
          <AlertIcon>
            <LoaderCircle className="animate-spin" />
          </AlertIcon>
          <AlertTitle className="[overflow-wrap:anywhere]">
            Collecting Maps, Google results and site checks. Google searches run in the browser worker and take a few
            minutes.
          </AlertTitle>
        </Alert>
      ) : null}

      {errors.length ? (
        <Alert variant="destructive" appearance="light" size="sm">
          <AlertIcon>
            <CircleAlert />
          </AlertIcon>
          <AlertTitle className="[overflow-wrap:anywhere]">{errors.join('. ')}</AlertTitle>
        </Alert>
      ) : null}

      <RivalsTable self={self} rivals={rivals} />
      <SearchesTable rows={rows} rivals={rivals} />
      <FixesCard fixes={fixes} pending={pending > 0} />
      {self?.site ? <SiteCard site={self.site} domain={self.domain} /> : null}
    </div>
  );
}
