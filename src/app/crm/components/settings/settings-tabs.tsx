// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SETTINGS_TABS, tabFromQuery } from '@/app/crm/lib/settings-tabs';

// D app/(protected)/user-management/settings/layout.tsx, subtracted to its line tabs (no react-query, settings
// context, loader or toolbar: the CRM frame's PageHeader sits above). A tab pushes its route; the active tab
// follows the pathname, and a click shows it at once.

export function SettingsTabs({ blank }: { blank: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState<string>(() => tabFromQuery(pathname.split('/')[3]));

  useEffect(() => {
    setActive(tabFromQuery(pathname.split('/')[3]));
  }, [pathname]);

  return (
    <Tabs value={active} onValueChange={(key) => (setActive(key), router.push('/crm/settings/' + key))}>
      {/* The strip scrolls sideways inside its own box when the tabs don't fit. */}
      <div className="overflow-x-auto contain-inline-size" data-settings-tabs>
        <TabsList variant="line" className="min-w-max">
          {SETTINGS_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="justify-start py-3">
              {t.label}
              {t.key === 'profile' && blank ? (
                <span title="Not filled in" className="ms-1.5 size-1.5 rounded-full bg-yellow-500" />
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  );
}
