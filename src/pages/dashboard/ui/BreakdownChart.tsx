import { useMemo } from 'react';
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts';

import { ChartContainer, type ChartConfig } from '@/shared/ui/chart';

interface BreakdownChartProps {
  data: Array<{ label: string; count: number }>;
  /** Name of the measured value, for assistive technology. */
  valueLabel: string;
}

/** Horizontal bars for a count per category. Every bar carries its value. */
export function BreakdownChart({ data, valueLabel }: BreakdownChartProps) {
  const config = useMemo<ChartConfig>(() => ({ count: { label: valueLabel, color: 'var(--chart-accent)' } }), [valueLabel]);

  return (
    <ChartContainer config={config} className="w-full" style={{ height: data.length * 40 + 8, aspectRatio: 'auto' }}>
      <BarChart data={data} layout="vertical" accessibilityLayer margin={{ right: 32 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={130} tickLine={false} axisLine={false} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={18}>
          <LabelList dataKey="count" position="right" className="fill-foreground" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
