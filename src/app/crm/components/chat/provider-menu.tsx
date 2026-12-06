// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import Link from 'next/link';
import { Check, ChevronDown, Settings2 } from 'lucide-react';
import { modelLabel } from '@/lib/agent/providers';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ProviderInfo } from '@/app/crm/lib/chat-state';

/** A provider's mark from public/brands; a single-colour mark takes the text colour, so it reads in light and dark. */
export function ProviderMark({
  provider,
  className,
}: {
  provider: Pick<ProviderInfo, 'mark' | 'mono'>;
  className?: string;
}) {
  if (provider.mono) {
    return (
      <span
        aria-hidden
        className={cn('inline-block shrink-0 bg-current mask-contain mask-no-repeat mask-center', className)}
        style={{ maskImage: `url(${provider.mark})`, WebkitMaskImage: `url(${provider.mark})` }}
      />
    );
  }
  return <img src={provider.mark} alt="" className={cn('shrink-0', className)} />;
}

/** The provider and model in use, as a line: "Name · model". */
export function ProviderLine({ provider }: { provider: ProviderInfo }) {
  return (
    <span className="flex min-w-0 items-center gap-1">
      <ProviderMark provider={provider} className="size-3.5" />
      <span className="truncate">
        {provider.name} · {modelLabel(provider.model)}
      </span>
    </span>
  );
}

/**
 * The provider picker: each row is the mark, the name and the model, with a check on the current one. A provider
 * without a key is disabled, its env var as the badge. `compact` is the "Name · model" line the chat sheet shows.
 */
export function ProviderMenu({
  providers,
  current,
  onPick,
  compact = false,
}: {
  providers: ProviderInfo[];
  current: string;
  onPick(id: string): void;
  compact?: boolean;
}) {
  const selected = providers.find((p) => p.id === current) ?? providers[0];
  if (!selected) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <Button
            variant="ghost"
            size="sm"
            className="relative -start-1.5 h-6 max-w-full gap-1 px-1.5 font-normal text-muted-foreground"
          >
            <ProviderMark provider={selected} className="size-3.5" />
            <span className="truncate">
              {selected.name} · {modelLabel(selected.model)}
            </span>
            <ChevronDown className="size-3.5" />
          </Button>
        ) : (
          <Button
            variant="outline"
            appearance="ghost"
            autoHeight
            className="group rounded-2xl border-border bg-background/60 py-1.5 hover:bg-accent/60"
          >
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <ProviderMark provider={selected} className="size-4" />
                <span className="text-sm font-semibold text-foreground leading-5">{modelLabel(selected.model)}</span>
              </div>

              <ChevronDown className="size-4" />
            </div>
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80" sideOffset={compact ? 4 : 12}>
        {providers.map((p) => (
          <DropdownMenuItem
            key={p.id}
            data-active={p.id === selected.id}
            disabled={!p.keyed}
            className="items-start gap-2.5 rounded-xl px-2 py-2.5 transition-all data-[active=true]:bg-muted cursor-pointer"
            onClick={() => {
              if (p.id !== selected.id) onPick(p.id);
            }}
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-input">
              <ProviderMark provider={p} className="size-4" />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">{p.name}</span>
                {!p.keyed ? (
                  <Badge variant="outline" size="xs">
                    {p.env}
                  </Badge>
                ) : null}
              </div>
              <span className="truncate text-xs text-muted-foreground/80">{modelLabel(p.model)}</span>
            </div>
            {p.id === selected.id ? <Check className="size-4 self-center" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/crm/settings/assistant">
            <Settings2 />
            Models and keys
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
