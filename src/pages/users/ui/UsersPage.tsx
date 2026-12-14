import { useTranslation } from 'react-i18next';

import { RoleSelect } from '@/features/change-user-role';
import { useGetMeQuery, UserAvatar } from '@/entities/session';
import { useGetUsersQuery } from '@/entities/user';
import { getErrorMessage } from '@/shared/api';
import { Card, CardContent } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

/** Container: reads the accounts and chooses which state of the request to show. */
export function UsersPage() {
  const { t } = useTranslation();
  const { data: me } = useGetMeQuery();
  const { data: users, isLoading, isError, error, refetch } = useGetUsersQuery();

  return (
    <>
      <PageHeader title={t('users.title')} description={t('users.description')} />
      <Card>
        <CardContent>
          {isLoading && <LoadingState label={t('common.loading')} />}
          {isError && !users && (
            <ErrorState
              title={t('common.errorTitle')}
              message={getErrorMessage(error, t('common.networkError'))}
              retryLabel={t('common.retry')}
              onRetry={refetch}
            />
          )}
          {users?.length === 0 && <EmptyState title={t('users.empty')} />}
          {users && users.length > 0 && (
            <ul className="divide-y">
              {users.map((user) => (
                <li key={user.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <UserAvatar name={user.name} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-medium">
                      {user.name}
                      {user.id === me?.id && <span className="font-normal text-muted-foreground"> · {t('users.you')}</span>}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {user.email} · {user.organization}
                    </p>
                  </div>
                  {/* The server refuses a change of one's own role, so it is not offered. */}
                  <RoleSelect user={user} disabled={user.id === me?.id} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
