import { useTranslation } from 'react-i18next';

import type { ReviewStatus } from '@/shared/api';
import { Badge } from '@/shared/ui/badge';

const VARIANTS = {
  pending: 'outline',
  confirmed_fraud: 'destructive',
  confirmed_legit: 'secondary',
} as const satisfies Record<ReviewStatus, string>;

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANTS[status]}>{t(`call.status.${status}`)}</Badge>;
}
