import { useTranslation } from 'react-i18next';

import type { ModalityScores } from '@/shared/api';
import { cn } from '@/shared/lib/utils';

import { getRiskLevel, type RiskLevel } from '../lib/risk';

const ORDER = ['text', 'audio', 'spoof', 'fused'] as const satisfies ReadonlyArray<keyof ModalityScores>;

const FILL: Record<RiskLevel, string> = {
  high: 'bg-destructive',
  medium: 'bg-amber-500',
  low: 'bg-emerald-500',
};

/** Fraud probability of every modality and of the fused model, as labelled bars. */
export function ScoreBreakdown({ scores }: { scores: ModalityScores }) {
  const { t } = useTranslation();
  return (
    <dl className="grid gap-2">
      {ORDER.map((key) => {
        const value = scores[key];
        return (
          <div key={key} className="grid grid-cols-[minmax(0,9rem)_minmax(3rem,1fr)_2.5rem] items-center gap-3 text-sm">
            <dt className={cn('text-muted-foreground', key === 'fused' && 'font-medium text-foreground')}>
              {t(`call.modality.${key}`)}
            </dt>
            <dd className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full', FILL[getRiskLevel(value)])}
                style={{ width: `${value * 100}%` }}
              />
            </dd>
            <dd className="text-right tabular-nums">{value.toFixed(2)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
