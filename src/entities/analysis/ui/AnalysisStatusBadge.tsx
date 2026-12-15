import { CircleNotchIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import type { AnalysisStatus } from '@/shared/api';
import { Badge } from '@/shared/ui/badge';

const VARIANTS = {
  queued: 'outline',
  processing: 'outline',
  done: 'secondary',
  failed: 'destructive',
} as const satisfies Record<AnalysisStatus, string>;

export function AnalysisStatusBadge({ status }: { status: AnalysisStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant={VARIANTS[status]}>
      {(status === 'queued' || status === 'processing') && <CircleNotchIcon className="animate-spin" />}
      {t(`analysis.status.${status}`)}
    </Badge>
  );
}
