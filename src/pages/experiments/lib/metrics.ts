import type { ModelResult } from '@/shared/api';

export type MetricKey = Exclude<keyof ModelResult, 'id'>;

export const METRICS: Record<MetricKey, { higherIsBetter: boolean; format: (value: number) => string }> = {
  f1: { higherIsBetter: true, format: (value) => value.toFixed(3) },
  rocAuc: { higherIsBetter: true, format: (value) => value.toFixed(3) },
  eer: { higherIsBetter: false, format: (value) => value.toFixed(3) },
  delaySec: { higherIsBetter: false, format: (value) => value.toFixed(0) },
};

export const METRIC_KEYS = Object.keys(METRICS) as MetricKey[];

/** Id of the model that is best by the given metric. */
export function findBest(models: ModelResult[], metric: MetricKey): string | undefined {
  const { higherIsBetter } = METRICS[metric];
  return models.reduce<ModelResult | undefined>((best, model) => {
    if (!best) return model;
    return (higherIsBetter ? model[metric] > best[metric] : model[metric] < best[metric]) ? model : best;
  }, undefined)?.id;
}
