// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { BRAND, title } from '@/brand';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SESSION_COOKIE, isValidSession } from '@/lib/auth';
import {
  AUTH_PARAMS,
  backTo,
  checkAuthRequest,
  readAuthParams,
} from '@/lib/oauthRequest';
import { loginMessage } from '../../(auth)/login-message';
import { ClassicLayout } from '../../(auth)/layouts/classic';

export const dynamic = 'force-dynamic';
export const metadata = { title: title('Connect') };

// The owner approves a connector here: with the app password, or with one click when already signed in.
export default async function Authorize({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string) =>
    typeof sp[k] === 'string' ? (sp[k] as string) : undefined;
  const p = readAuthParams(one);
  const r = checkAuthRequest(p);
  if ('error' in r)
    return (
      <ClassicLayout>
        <Alert variant="destructive">
          <AlertIcon>
            <AlertCircle />
          </AlertIcon>
          <AlertTitle>{r.error}</AlertTitle>
        </Alert>
      </ClassicLayout>
    );
  if (r.problem)
    redirect(backTo(r.redirectUri, { error: r.problem, state: p.state }));
  const signedIn = await isValidSession(
    (await cookies()).get(SESSION_COOKIE)?.value,
  );
  const message = loginMessage(one('error'), one('wait'));
  return (
    <ClassicLayout>
      <form method="post" action="/oauth/approve" className="block w-full space-y-5">
        <div className="space-y-1.5 pb-3">
          <h1 className="text-2xl font-semibold tracking-tight text-center">
            {`Connect ${r.client.client_name || 'this app'}`}
          </h1>
        </div>

        {AUTH_PARAMS.map((k) =>
          p[k] ? <input key={k} type="hidden" name={k} value={p[k]} /> : null,
        )}

        {message && (
          <Alert variant="destructive">
            <AlertIcon>
              <AlertCircle />
            </AlertIcon>
            <AlertTitle>{message}</AlertTitle>
          </Alert>
        )}

        {signedIn ? null : (
          <Input
            type="password"
            name="password"
            placeholder={`${BRAND.name} password`}
            aria-label={`${BRAND.name} password`}
            autoFocus
            autoComplete="current-password"
          />
        )}

        <div className="flex flex-col gap-2.5">
          <Button type="submit" name="decision" value="allow">
            Allow
          </Button>
          <Button type="submit" name="decision" value="deny" variant="outline">
            Cancel
          </Button>
        </div>
      </form>
    </ClassicLayout>
  );
}
