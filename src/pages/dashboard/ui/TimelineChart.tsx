import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';

import type { AnalyticsSummary } from '@/shared/api';
import { formatDay } from '@/shared/lib/format';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/ui/chart';

/** Calls per day, split by the verdict of the model. */
export function TimelineChart({ timeline }: { timeline: AnalyticsSummary['timeline'] }) {
  const { t, i18n } = useTranslation();

  const config = useMemo<ChartConfig>(
    () => ({
      fraud: { label: t('call.verdict.fraud'), color: 'var(--chart-fraud)' },
      legit: { label: t('call.verdict.legit'), color: 'var(--chart-legit)' },
    }),
    [t],
  );
  const data = useMemo(
    () => timeline.map((day) => ({ ...day, label: formatDay(day.date, i18n.language) })),
    [timeline, i18n.language],
  );

  return (
    <ChartContainer config={config} className="h-64 w-full">
      <BarChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
        <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="legit" stackId="calls" fill="var(--color-legit)" radius={[0, 0, 3, 3]} />
        <Bar dataKey="fraud" stackId="calls" fill="var(--color-fraud)" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
