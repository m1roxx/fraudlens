import { useTranslation } from 'react-i18next';

import { MarkAllReadButton } from '@/features/notification-inbox';
import { NotificationItem, useNotifications } from '@/entities/notification';
import { Card, CardContent } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { notifications, unreadCount, isLoading, isError, refetch } = useNotifications();

  return (
    <>
      <PageHeader
        title={t('notifications.title')}
        description={t('notifications.description')}
        actions={<MarkAllReadButton disabled={unreadCount === 0} />}
      />
      <Card>
        <CardContent>
          {isLoading && <LoadingState label={t('common.loading')} />}
          {isError && notifications.length === 0 && (
            <ErrorState
              title={t('common.errorTitle')}
              message={t('common.networkError')}
              retryLabel={t('common.retry')}
              onRetry={refetch}
            />
          )}
          {!isLoading && !isError && notifications.length === 0 && <EmptyState title={t('notifications.empty')} />}
          {notifications.length > 0 && (
            <ul className="divide-y">
              {notifications.map((notification) => (
                <li key={notification.id} className="py-3 first:pt-0 last:pb-0">
                  <NotificationItem notification={notification} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
