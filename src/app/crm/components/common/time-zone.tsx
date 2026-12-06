// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { TZ_COOKIE, fmtDay } from '@/app/crm/lib/time';

const ZoneContext = createContext('UTC');

/** The zone the server rendered in (the tz cookie). After mount it tells the server the browser's zone when that differs. */
export function TimeZoneProvider({ zone, children }: { zone: string; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    let browser = '';
    try {
      browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!browser) return;
    const stored = document.cookie.split('; ').find((c) => c.startsWith(`${TZ_COOKIE}=`));
    if (!stored || decodeURIComponent(stored.slice(TZ_COOKIE.length + 1)) !== browser) {
      const secure = location.protocol === 'https:' ? '; secure' : '';
      document.cookie = `${TZ_COOKIE}=${encodeURIComponent(browser)}; path=/; max-age=31536000; samesite=lax${secure}`;
    }
    // Once per mount: the server renders again in the browser's zone.
    if (browser !== zone) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <ZoneContext.Provider value={zone}>{children}</ZoneContext.Provider>;
}

export function useTimeZone(): string {
  return useContext(ZoneContext);
}

/** A timestamp as a day ("Nov 30") in the viewer's zone. */
export function ZoneDay({ ts }: { ts: number }) {
  return <>{fmtDay(ts, useTimeZone(), Date.now())}</>;
}
