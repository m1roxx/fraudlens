import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/shared/ui/chart';

import type { EarlyPoint } from '../lib/metrics';

/** Quality of the model against the number of utterances it has heard. */
export const EarlyDetectionChart = memo(function EarlyDetectionChart({ points }: { points: EarlyPoint[] }) {
  const { t } = useTranslation();
  const config = useMemo<ChartConfig>(
    () => ({
      f1: { label: t('corpus.metric.f1'), color: 'var(--chart-accent)' },
      falseAlarmRate: { label: t('corpus.metric.falseAlarmRate'), color: 'var(--chart-fraud)' },
    }),
    [t],
  );

  return (
    <ChartContainer config={config} className="h-56 w-full">
      <LineChart data={points} accessibilityLayer margin={{ top: 8, right: 16, left: 4, bottom: 16 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          type="number"
          dataKey="turns"
          domain={['dataMin', 'dataMax']}
          ticks={[1, 4, 8, 12, 16, 20, 24]}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          label={{ value: t('corpus.early.axis'), position: 'insideBottom', offset: -12 }}
        />
        <YAxis domain={[0, 1]} width={36} tickLine={false} axisLine={false} tickFormatter={(value: number) => value.toFixed(2)} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => t('corpus.early.tooltip', { value: payload[0]?.payload.turns })}
            />
          }
        />
        <ChartLegend verticalAlign="top" content={<ChartLegendContent />} />
        <Line dataKey="f1" stroke="var(--color-f1)" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line dataKey="falseAlarmRate" stroke="var(--color-falseAlarmRate)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
  );
});
