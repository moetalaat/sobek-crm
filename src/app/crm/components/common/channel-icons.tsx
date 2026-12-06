// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Mail, Phone } from 'lucide-react';
import { leadChannels } from '@/lib/crmTypes';
import type { Values } from '@/lib/crmTypes';
import { toAbsoluteUrl } from '@/lib/helpers';
import { cn } from '@/lib/utils';

// A lead's channels as icons (checklist D1, D2): best channel first, muted when that platform is quiet. Email and
// phone are lucide icons, the rest the brand logos; X and TikTok have a dark-mode file. With `links` each icon is a
// link (mailto, tel, or the profile in a new tab); without, they are plain marks, for use inside a card's own link.

/** The logos that have a light-on-dark file of their own. */
const DARK_LOGO = new Set(['x', 'tiktok']);

function Mark({ channel }: { channel: string }) {
  if (channel === 'email') return <Mail className="size-4" />;
  if (channel === 'phone') return <Phone className="size-4" />;
  const src = (name: string) => toAbsoluteUrl(`/media/brand-logos/${name}.svg`);
  return DARK_LOGO.has(channel) ? (
    <>
      <img src={src(channel)} alt="" className="size-4 dark:hidden" />
      <img src={src(`${channel}-dark`)} alt="" className="size-4 light:hidden" />
    </>
  ) : (
    <img src={src(channel)} alt="" className="size-4" />
  );
}

export function ChannelIcons({ data, links }: { data: Values; links?: boolean }) {
  const channels = leadChannels(data);
  if (!channels.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
      {channels.map((c) => {
        const title = [c.label, c.best ? 'best channel' : null, c.activity ? `${c.activity}` : null].filter(Boolean).join(', ');
        const className = cn('inline-flex size-5 items-center justify-center', c.quiet && 'opacity-40');
        if (!links) {
          return (
            <span key={c.key} title={title} className={className}>
              <Mark channel={c.key} />
            </span>
          );
        }
        const social = c.href.startsWith('http');
        return (
          <a
            key={c.key}
            href={c.href}
            title={title}
            aria-label={title}
            {...(social ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className={cn(className, 'rounded-sm hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/30 outline-hidden')}
          >
            <Mark channel={c.key} />
          </a>
        );
      })}
    </div>
  );
}
