// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { CircleAlert, LoaderCircle, Search } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// D8: what to look for and where. Enter submits; an empty field sends nothing. The server's own refusal and a
// network failure show in the banner, joined with ". ".

export const LIMITS = [20, 40, 60];

export function SearchForm({
  limit,
  onLimit,
  busy,
  onSearch,
}: {
  limit: number;
  onLimit(limit: number): void;
  busy: boolean;
  /** Sends the search; resolves to the error to show, or null when it was queued. */
  onSearch(query: string, location: string): Promise<string | null>;
}) {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!query.trim() || !location.trim()) {
      setError('Add what to look for and where');
      return;
    }
    setError(await onSearch(query.trim(), location.trim()));
  }

  return (
    <Card>
      <CardContent className="py-5">
        <form className="space-y-4" onSubmit={(e) => void submit(e)}>
          {error ? (
            <Alert variant="destructive" appearance="light" size="sm">
              <AlertIcon>
                <CircleAlert />
              </AlertIcon>
              <AlertTitle className="[overflow-wrap:anywhere]">{error}</AlertTitle>
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_9rem_auto] lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="find-query">Business type</Label>
              <Input id="find-query" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Plumber" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="find-location">City and country</Label>
              <Input
                id="find-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Leeds, UK"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="find-limit">Results</Label>
              <Select value={String(limit)} onValueChange={(v) => onLimit(Number(v))}>
                <SelectTrigger id="find-limit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LIMITS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} results
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <Search />}
              Search Maps
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
