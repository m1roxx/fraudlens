import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from 'recharts';

import type { StreamingPoint } from '@/shared/api';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/shared/ui/chart';

/**
 * Accuracy against time to alert for different sliding windows:
 * a longer window is more accurate but warns the subscriber later.
 */
export function StreamingChart({ points }: { points: StreamingPoint[] }) {
  const { t } = useTranslation();
  const config = useMemo<ChartConfig>(
    () => ({ f1: { label: t('experiments.metric.f1'), color: 'var(--chart-accent)' } }),
    [t],
  );
  const data = useMemo(
    () => points.map((point) => ({
        ...point,
        window: t('experiments.windowLabel', { value: point.windowSec }),
        // Short labels on the chart itself, so they do not collide on a phone.
        short: t('dashboard.seconds', { value: point.windowSec }),
      })),
    [points, t],
  );

  return (
    <ChartContainer config={config} className="h-64 w-full">
      <LineChart data={data} accessibilityLayer margin={{ top: 24, right: 24, left: 4, bottom: 16 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          type="number"
          dataKey="delaySec"
          domain={['dataMin - 2', 'dataMax + 2']}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          label={{ value: t('experiments.delayAxis'), position: 'insideBottom', offset: -12 }}
        />
        <YAxis domain={[0.7, 1]} ticks={[0.7, 0.8, 0.9, 1]} width={36} tickLine={false} axisLine={false} tickFormatter={(value: number) => value.toFixed(2)} />
        <ChartTooltip content={<ChartTooltipContent labelKey="window" />} />
        <Line dataKey="f1" stroke="var(--color-f1)" strokeWidth={2} dot={{ r: 4, fill: 'var(--color-f1)' }} isAnimationActive={false}>
          <LabelList dataKey="short" position="top" offset={10} className="fill-muted-foreground" />
        </Line>
      </LineChart>
    </ChartContainer>
  );
}
