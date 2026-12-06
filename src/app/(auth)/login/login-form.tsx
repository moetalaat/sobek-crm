// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// A plain form post to /api/login, so signing in works with JavaScript off.
export function LoginForm({ message }: { message: string | null }) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <form method="post" action="/api/login" className="block w-full space-y-5">
      <div className="space-y-1.5 pb-3">
        <h1 className="text-2xl font-semibold tracking-tight text-center">
          Sign in
        </h1>
      </div>

      {message && (
        <Alert variant="destructive">
          <AlertIcon>
            <AlertCircle />
          </AlertIcon>
          <AlertTitle>{message}</AlertTitle>
        </Alert>
      )}

      <div className="relative">
        <Input
          name="password"
          placeholder="Password"
          aria-label="Password"
          type={passwordVisible ? 'text' : 'password'}
          autoFocus
          autoComplete="current-password"
        />
        <Button
          type="button"
          variant="ghost"
          mode="icon"
          size="sm"
          onClick={() => setPasswordVisible(!passwordVisible)}
          className="absolute end-0 top-1/2 -translate-y-1/2 h-7 w-7 me-1.5 bg-transparent!"
          aria-label={passwordVisible ? 'Hide password' : 'Show password'}
        >
          {passwordVisible ? (
            <EyeOff className="text-muted-foreground" />
          ) : (
            <Eye className="text-muted-foreground" />
          )}
        </Button>
      </div>

      <Button type="submit" className="w-full">
        Sign in
      </Button>
    </form>
  );
}
