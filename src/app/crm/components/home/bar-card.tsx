// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import Link from 'next/link';
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from 'recharts';
import type { Bar as BarRow } from '@/app/crm/lib/home';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardToolbar } from '@/components/ui/card';
import { ChartContainer } from '@/components/ui/chart';
import type { ChartConfig } from '@/components/ui/chart';
import { ScrollArea } from '@/components/ui/scroll-area';
import { fmtMoney } from '@/lib/crmTypes';

// C app/crm/dashboard/lead-analytics.tsx's ChartContainer, with a vertical BarChart: one bar per option in its colour.

const config = { value: { label: 'Value' } } satisfies ChartConfig;
const ROW = 36;
const money = (x: number) => fmtMoney(x) || fmtMoney(0);

export function BarCard({
  title,
  href,
  linkLabel,
  bars,
  money: asMoney,
}: {
  title: string;
  href: string;
  linkLabel: string;
  bars: BarRow[];
  /** Deals: the label reads "count · money". Leads: the count. */
  money: boolean;
}) {
  const byLabel = new Map(bars.map((b) => [b.label, b]));
  const label = (name: string) => {
    const b = byLabel.get(name);
    return b ? (asMoney ? `${b.count} · ${money(b.value)}` : String(b.count)) : '';
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardToolbar>
          <Button variant="dim" size="sm" asChild>
            <Link href={href}>{linkLabel}</Link>
          </Button>
        </CardToolbar>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-[300px]">
          <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(300, bars.length * ROW) }}>
            <BarChart data={bars} layout="vertical" margin={{ top: 8, bottom: 8, left: 8, right: asMoney ? 96 : 40 }}>
              <XAxis type="number" hide domain={[0, 'dataMax']} />
              <YAxis
                type="category"
                dataKey="label"
                width={104}
                axisLine={false}
                tickLine={false}
                interval={0}
                tick={({ x, y, payload }) => (
                  <text
                    x={x}
                    y={y}
                    dy={4}
                    textAnchor="end"
                    fontSize={12}
                    className={byLabel.get(payload.value)?.value ? 'fill-foreground' : 'fill-muted-foreground'}
                  >
                    {payload.value}
                  </text>
                )}
              />
              <Bar dataKey="value" radius={4} barSize={14} minPointSize={0} isAnimationActive={false}>
                {bars.map((b) => (
                  <Cell key={b.label} fill={b.color} />
                ))}
                <LabelList
                  dataKey="label"
                  content={({ x, y, width, height, value }) => (
                    <text
                      x={Number(x) + Number(width) + 6}
                      y={Number(y) + Number(height) / 2}
                      dy={4}
                      fontSize={12}
                      className="fill-muted-foreground"
                    >
                      {label(String(value))}
                    </text>
                  )}
                />
              </Bar>
            </BarChart>
          </ChartContainer>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
