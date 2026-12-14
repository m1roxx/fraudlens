import { ShieldCheckIcon, ShieldWarningIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import type { ReviewStatus } from '@/shared/api';
import { Button } from '@/shared/ui/button';

import { useReviewCallMutation } from '../api/reviewCallApi';

interface ReviewActionsProps {
  callId: string;
  status: ReviewStatus;
}

/** The analyst's decision on a call. The result is reported by the app layer. */
export function ReviewActions({ callId, status }: ReviewActionsProps) {
  const { t } = useTranslation();
  const [reviewCall, { isLoading }] = useReviewCallMutation();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="destructive"
        className="max-sm:flex-1"
        disabled={isLoading || status === 'confirmed_fraud'}
        onClick={() => reviewCall({ id: callId, label: 'fraud' })}
      >
        <ShieldWarningIcon data-icon="inline-start" />
        {t('review.confirmFraud')}
      </Button>
      <Button
        variant="outline"
        className="max-sm:flex-1"
        disabled={isLoading || status === 'confirmed_legit'}
        onClick={() => reviewCall({ id: callId, label: 'legit' })}
      >
        <ShieldCheckIcon data-icon="inline-start" />
        {t('review.markLegit')}
      </Button>
    </div>
  );
}
