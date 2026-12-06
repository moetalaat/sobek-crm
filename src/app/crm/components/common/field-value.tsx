// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { display, optionColor, splitTags } from '@/lib/crmTypes';
import type { Field, Labels } from '@/lib/crmTypes';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { OptionDot } from './option-dot';

// A field value as a list cell or a read-only value shows it (checklist B10). Links inside stop the click there,
// so a table row's own click doesn't fire too.

const stop = (e: MouseEvent) => e.stopPropagation();

const LINK = 'hover:text-primary';

function Empty() {
  return <span className="text-muted-foreground">—</span>;
}

export function FieldValue({ field, value, labels }: { field?: Field; value: unknown; labels: Labels }) {
  if (value === null || value === undefined || value === '') return <Empty />;
  const text = display(field, value, labels);
  if (!field) return <span className="truncate">{text}</span>;

  switch (field.type) {
    case 'select':
      return (
        <span className="inline-flex items-center gap-1.5">
          <OptionDot color={optionColor(field, value)} />
          {text}
        </span>
      );
    case 'email':
      return (
        <a href={`mailto:${value}`} className={LINK} onClick={stop}>
          {text}
        </a>
      );
    case 'phone':
      return (
        <a href={`tel:${String(value).replace(/[^\d+]/g, '')}`} className={LINK} onClick={stop}>
          {text}
        </a>
      );
    case 'url':
      return (
        <a
          href={String(value)}
          target="_blank"
          rel="noopener noreferrer"
          title={String(value)}
          className={`inline-flex max-w-full items-center gap-1 ${LINK}`}
          onClick={stop}
        >
          <span className="truncate">{text}</span>
          <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
        </a>
      );
    case 'lookup': {
      const linked = labels[Number(value)];
      if (!linked) return <Empty />;
      const Icon = MODULE_ICONS[linked.module];
      return (
        <Link
          href={`/crm/${linked.module}/${value}`}
          className={`inline-flex max-w-full items-center gap-1.5 ${LINK}`}
          onClick={stop}
        >
          <Icon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{linked.name}</span>
        </Link>
      );
    }
    case 'tags': {
      const tags = splitTags(value);
      if (!tags.length) return <Empty />;
      return (
        <span className="flex gap-1.5 overflow-hidden">
          {tags.map((tag) => (
            <Badge key={tag} variant="outline" className="shrink-0">
              {tag}
            </Badge>
          ))}
        </span>
      );
    }
    case 'textarea':
      return <span className="truncate">{String(value).split('\n')[0]}</span>;
    case 'date':
    case 'datetime':
      // Wall-clock values carry no zone, so the server and the browser print the same text; the flag only covers the "this year" check.
      return <span suppressHydrationWarning>{text}</span>;
    default:
      return <span className="truncate">{text}</span>;
  }
}
