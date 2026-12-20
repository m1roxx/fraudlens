import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { formatPercent } from '@/shared/lib/format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

import type { CorpusMetrics } from '../lib/metrics';

const METRICS = ['f1', 'precision', 'recall', 'falseAlarmRate', 'hardFalseAlarmRate'] as const;

export const MetricsCards = memo(function MetricsCards({ metrics }: { metrics: CorpusMetrics }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {METRICS.map((metric) => (
        <Card key={metric} size="sm" className="last:col-span-2 lg:last:col-span-1">
          <CardHeader>
            <CardDescription>{t(`corpus.metric.${metric}`)}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {metric === 'f1' ? metrics.f1.toFixed(3) : formatPercent(metrics[metric], i18n.language)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">{t(`corpus.metricHint.${metric}`)}</CardContent>
        </Card>
      ))}
    </div>
  );
});
