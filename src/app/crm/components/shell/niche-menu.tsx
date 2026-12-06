// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, LogOut, Moon, Settings, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// The CRM frame's workspace dropdown (C sidebar-default-header.tsx) as Sobek's account menu: Settings and Sign Out,
// the niche scope (cookie `crm_niche`, read on the server by currentNiche()), and the theme.

type Niches = { niche: string | null; niches: string[] };

const NicheContext = createContext<Niches>({ niche: null, niches: [] });

export function NicheProvider({ niche, niches, children }: Niches & { children: ReactNode }) {
  const value = useMemo(() => ({ niche, niches }), [niche, niches]);
  return <NicheContext.Provider value={value}>{children}</NicheContext.Provider>;
}

export function useNiche(): Niches {
  return useContext(NicheContext);
}

export function NicheMenu() {
  const { niche, niches } = useNiche();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const label = niche ?? 'All niches';

  const pick = (v: string) => {
    document.cookie = 'crm_niche=' + encodeURIComponent(v) + '; path=/; max-age=31536000; samesite=lax';
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="flex items-center justify-between gap-2.5 px-1.5 hover:bg-accent -ms-0.5 min-w-0"
        >
          <span className="rounded-md bg-emerald-500 text-white text-sm shrink-0 size-6 flex items-center justify-center">
            {label.charAt(0).toUpperCase()}
          </span>
          <span className="text-foreground text-sm font-medium truncate in-data-[sidebar-collapsed]:hidden">
            {label}
          </span>
          <ChevronDown className="size-4 text-muted-foreground in-data-[sidebar-collapsed]:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-64 max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto"
        side="bottom"
        align="start"
        sideOffset={7}
        alignOffset={0}
      >
        {/* Account Section */}
        <DropdownMenuLabel>My Account</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/crm/settings">
              <Settings className="size-4" />
              <span>Settings</span>
            </Link>
          </DropdownMenuItem>
          <form method="post" action="/api/logout">
            {/* The menu stays open on select, so the form is still there when the browser posts it. */}
            <DropdownMenuItem asChild onSelect={(e) => e.preventDefault()}>
              <button type="submit" className="w-full">
                <LogOut className="size-4" />
                <span>Sign Out</span>
              </button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuGroup>

        {/* Niches Section */}
        {niches.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Niche</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={niche ?? ''} onValueChange={pick}>
              <DropdownMenuRadioItem value="">All niches</DropdownMenuRadioItem>
              {niches.map((n) => (
                <DropdownMenuRadioItem key={n} value={n}>
                  {n}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="size-4" />
          ) : (
            <Moon className="size-4" />
          )}
          <span>{resolvedTheme === 'dark' ? 'Light' : 'Dark'} Mode</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
