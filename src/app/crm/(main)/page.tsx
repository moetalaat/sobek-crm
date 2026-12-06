// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { Fragment } from 'react';
import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { House } from 'lucide-react';
import { title } from '@/brand';
import { Content } from '@/components/layouts/crm/components/content';
import { PageHeader } from '@/app/crm/components/common/page-header';
import { OptionDot } from '@/app/crm/components/common/option-dot';
import { BarCard } from '@/app/crm/components/home/bar-card';
import { KpiCards } from '@/app/crm/components/home/kpi-cards';
import { ListCard } from '@/app/crm/components/home/list-card';
import { homeData } from '@/app/crm/lib/home';
import { MODULE_ICONS } from '@/app/crm/lib/module-icons';
import { TZ_COOKIE, dayKey, fmtDay, safeZone } from '@/app/crm/lib/time';
import { scopedAll } from '@/app/crm/(main)/[module]/load-list';
import { labelsFor } from '@/lib/crm';
import { fieldOf, fmtDate, subtitle } from '@/lib/crmTypes';
import type { CrmRecord, Labels } from '@/lib/crmTypes';

export const metadata: Metadata = { title: title('CRM') };

const Row = ({ r, labels, right }: { r: CrmRecord; labels: Labels; right: ReactNode }) => {
  const Icon = MODULE_ICONS[r.module];
  const sub = subtitle(r, labels);
  return (
    <li className="flex items-center gap-3 px-5 py-3 text-sm">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <Link href={`/crm/${r.module}/${r.id}`} className="block truncate font-medium text-foreground hover:text-primary">
          {r.name || '—'}
        </Link>
        {sub ? <div className="truncate text-xs text-muted-foreground">{sub}</div> : null}
      </div>
      <div className="shrink-0 text-xs text-muted-foreground">{right}</div>
    </li>
  );
};

export default async function HomePage() {
  const zone = safeZone((await cookies()).get(TZ_COOKIE)?.value);
  const now = Date.now();
  const all = await scopedAll();
  const h = homeData(all, now, zone);
  const labels = labelsFor([...h.openTasks, ...h.toSend, ...h.recentLeads, ...h.upcoming]);
  const today = dayKey(now, zone);
  const msgStatus = fieldOf('messages', 'status');

  return (
    <>
      <PageHeader icon={House} title="Home" />
      <div className="container-fluid">
        <Content className="block space-y-6 py-5">
          <KpiCards kpis={h.kpis} />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <ListCard title="Open tasks" href="/crm/tasks" linkLabel="All tasks" empty="No open tasks">
              {h.openTasks.map((r) => {
                const due = String(r.data.due ?? '');
                return (
                  <Row
                    key={r.id}
                    r={r}
                    labels={labels}
                    right={<span className={due && due < today ? 'text-destructive' : undefined}>{fmtDate(due) || '—'}</span>}
                  />
                );
              })}
            </ListCard>
            <ListCard title="Messages to send" href="/crm/messages" linkLabel="All messages" empty="Nothing waiting to send">
              {h.toSend.map((r) => (
                <Row
                  key={r.id}
                  r={r}
                  labels={labels}
                  right={
                    <span className="inline-flex items-center gap-1.5">
                      <OptionDot color={msgStatus?.options?.find((o) => o.v === r.data.status)?.c ?? null} />
                      {String(r.data.status ?? '')}
                    </span>
                  }
                />
              ))}
            </ListCard>
            {/* A client component beside siblings: keyed Fragment (React 19.2 hydration, see implementer-common). */}
            <Fragment key="by-stage">
              <BarCard title="Pipeline by stage" href="/crm/deals" linkLabel="All deals" bars={h.byStage} money />
            </Fragment>
            <Fragment key="by-status">
              <BarCard title="Leads by status" href="/crm/leads" linkLabel="All leads" bars={h.byStatus} money={false} />
            </Fragment>
            <ListCard title="Recent leads" href="/crm/leads" linkLabel="All leads" empty="No leads yet">
              {h.recentLeads.map((r) => (
                <Row key={r.id} r={r} labels={labels} right={fmtDay(r.createdAt, zone, now)} />
              ))}
            </ListCard>
            <ListCard title="Upcoming meetings" empty="No upcoming meetings">
              {h.upcoming.map((r) => (
                <Row key={r.id} r={r} labels={labels} right={fmtDate(r.data.from, true) || '—'} />
              ))}
            </ListCard>
          </div>
        </Content>
      </div>
    </>
  );
}
