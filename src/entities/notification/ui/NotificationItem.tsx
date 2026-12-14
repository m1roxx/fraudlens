import { CheckCircleIcon, InfoIcon, WarningIcon, XCircleIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import type { Notification, NotificationKind } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';

const ICONS: Record<NotificationKind, { Icon: typeof InfoIcon; className: string }> = {
  info: { Icon: InfoIcon, className: 'text-muted-foreground' },
  success: { Icon: CheckCircleIcon, className: 'text-emerald-600 dark:text-emerald-400' },
  warning: { Icon: WarningIcon, className: 'text-amber-600 dark:text-amber-400' },
  error: { Icon: XCircleIcon, className: 'text-destructive' },
};

export function NotificationItem({ notification }: { notification: Notification }) {
  const { i18n, t } = useTranslation();
  const { Icon, className } = ICONS[notification.kind];
  return (
    <div className="flex gap-3">
      <Icon className={cn('mt-0.5 size-4 shrink-0', className)} weight="duotone" />
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm', !notification.read && 'font-medium')}>
          {notification.title}
          {!notification.read && <span className="sr-only"> ({t('notifications.unread')})</span>}
        </p>
        <p className="text-sm text-muted-foreground">{notification.body}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(notification.createdAt, i18n.language)}</p>
      </div>
      {!notification.read && <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
    </div>
  );
}
