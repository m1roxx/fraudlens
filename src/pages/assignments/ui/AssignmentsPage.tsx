import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation } from 'react-router';

import { fetchAnalysts, selectAnalysts } from '@/entities/assignment';
import { getErrorMessage } from '@/shared/api';
import { routes } from '@/shared/config';
import { useAppDispatch } from '@/shared/lib/redux';
import { cn } from '@/shared/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { ErrorState, LoadingState } from '@/shared/ui/query-state';

/** The filters go along to the next queue, the page number does not. */
function withoutPage(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('page');
  return params.toString();
}

/** The shared layout of the queues: the list of analysts stays while the nested route changes. */
export function AssignmentsPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { items, status, error } = useSelector(selectAnalysts);
  const search = withoutPage(useLocation().search);

  useEffect(() => {
    void dispatch(fetchAnalysts());
  }, [dispatch]);

  const link = (pathname: string, title: string, hint?: string) => (
    <NavLink
      to={{ pathname, search }}
      end
      className={({ isActive }) =>
        cn(
          'grid gap-0.5 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted',
          isActive && 'bg-muted font-medium',
        )
      }
    >
      <span className="truncate">{title}</span>
      {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
    </NavLink>
  );

  return (
    <>
      <PageHeader title={t('assignments.title')} description={t('assignments.description')} />
      <div className="grid items-start gap-4 xl:grid-cols-[16rem_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{t('assignments.queues')}</CardTitle>
          </CardHeader>
          <CardContent className="px-2">
            <nav aria-label={t('assignments.queues')} className="grid gap-1 sm:max-xl:grid-cols-2">
              {link(routes.assignments, t('assignments.unassigned'))}
              {items?.map(({ id, name, pending, total }) => (
                <div key={id} className="contents">
                  {link(
                    `${routes.assignments}/${encodeURIComponent(id)}`,
                    name,
                    t('assignments.workload', { pending, total }),
                  )}
                </div>
              ))}
            </nav>
            {!items && status !== 'failed' && <LoadingState label={t('common.loading')} className="py-6" />}
            {error && (
              <ErrorState
                title={t('assignments.analystsError')}
                message={getErrorMessage(error, t('common.networkError'))}
                retryLabel={t('common.retry')}
                onRetry={() => void dispatch(fetchAnalysts())}
                className="py-6"
              />
            )}
          </CardContent>
        </Card>
        <Outlet />
      </div>
    </>
  );
}
