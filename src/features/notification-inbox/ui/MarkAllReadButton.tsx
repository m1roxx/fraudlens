import { ChecksIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';

import { useMarkAllRead } from '../model/useMarkAllRead';

export function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation();
  const markAllRead = useMarkAllRead();
  return (
    <Button variant="outline" size="sm" disabled={disabled} onClick={markAllRead}>
      <ChecksIcon data-icon="inline-start" />
      {t('notifications.markAllRead')}
    </Button>
  );
}
