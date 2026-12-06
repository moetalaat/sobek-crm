// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { LoaderCircle, Play } from 'lucide-react';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardHeading, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { defaultSearches } from '@/app/crm/lib/intel';

// D9: what to analyse. Business type, the town, and the Google searches to check (blank: the server's three).

export type FormValues = { niche: string; location: string; keywords: string };

export function AnalysisForm({
  values,
  onChange,
  hasAnalysis,
  busy,
  error,
  onRun,
  onCancel,
}: {
  values: FormValues;
  onChange(patch: Partial<FormValues>): void;
  hasAnalysis: boolean;
  busy: boolean;
  error: string | null;
  onRun(): void;
  onCancel(): void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardHeading>
          <CardTitle>{hasAnalysis ? 'Analysis settings' : 'Analyse against local competitors'}</CardTitle>
        </CardHeading>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onRun();
          }}
        >
          {error ? (
            <Alert variant="destructive" appearance="light" size="sm">
              <AlertTitle className="[overflow-wrap:anywhere]">{error}</AlertTitle>
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="intel-niche">Business type</Label>
              <Input
                id="intel-niche"
                value={values.niche}
                onChange={(e) => onChange({ niche: e.target.value })}
                placeholder="Dentist"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="intel-location">City and country</Label>
              <Input
                id="intel-location"
                value={values.location}
                onChange={(e) => onChange({ location: e.target.value })}
                placeholder="Cairo, Egypt"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="intel-keywords">Searches to check, one per line</Label>
            <Textarea
              id="intel-keywords"
              rows={4}
              value={values.keywords}
              onChange={(e) => onChange({ keywords: e.target.value })}
              placeholder={defaultSearches(values.niche, values.location).join('\n')}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <Play />}
              {hasAnalysis ? 'Run again' : 'Run analysis'}
            </Button>
            {hasAnalysis ? (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
