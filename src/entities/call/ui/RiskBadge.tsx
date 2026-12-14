import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { Badge } from '@/shared/ui/badge';

import { getRiskLevel, type RiskLevel } from '../lib/risk';

const STYLES: Record<RiskLevel, string> = {
  high: 'border-transparent bg-destructive/15 text-destructive',
  medium: 'border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400',
  low: 'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
};

export function RiskBadge({ score, className }: { score: number; className?: string }) {
  const { t } = useTranslation();
  const level = getRiskLevel(score);
  return (
    <Badge variant="outline" className={cn('tabular-nums', STYLES[level], className)}>
      {t(`call.risk.${level}`)} · {score.toFixed(2)}
    </Badge>
  );
}
