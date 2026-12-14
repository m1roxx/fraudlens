import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from 'recharts';

import type { ModelResult } from '@/shared/api';
import { ChartContainer, type ChartConfig } from '@/shared/ui/chart';

import { findBest, METRICS, type MetricKey } from '../lib/metrics';

/** One bar per model for the chosen metric; the best model is highlighted. */
export function ModelComparisonChart({ models, metric }: { models: ModelResult[]; metric: MetricKey }) {
  const { t } = useTranslation();
  const bestId = findBest(models, metric);
  const { format } = METRICS[metric];

  const config = useMemo<ChartConfig>(() => ({ value: { label: t(`experiments.metric.${metric}`) } }), [t, metric]);
  const data = useMemo(
    () => models.map((model) => ({ id: model.id, label: t(`experiments.model.${model.id}`), value: model[metric] })),
    [models, metric, t],
  );

  return (
    <ChartContainer config={config} className="w-full" style={{ height: data.length * 44 + 8, aspectRatio: 'auto' }}>
      <BarChart data={data} layout="vertical" accessibilityLayer margin={{ right: 48 }}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="label" width={170} tickLine={false} axisLine={false} />
        <Bar dataKey="value" radius={4} barSize={20}>
          {data.map((entry) => (
            <Cell key={entry.id} fill={entry.id === bestId ? 'var(--chart-accent)' : 'var(--chart-muted)'} />
          ))}
          <LabelList dataKey="value" position="right" className="fill-foreground" formatter={(value) => format(Number(value))} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
