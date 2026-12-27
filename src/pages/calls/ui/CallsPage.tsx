import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useMatch, useNavigate } from 'react-router';

import { CallFiltersBar, useCallFilters } from '@/features/filter-calls';
import { useGetCallsQuery } from '@/entities/call';
import { getErrorMessage } from '@/shared/api';
import { routes } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardFooter } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

import { CallsList } from './CallsList';
import { CallsTable } from './CallsTable';

/**
 * Container of the calls screen. It owns the data (list query, filters from the
 * URL) and passes it to presentational components. The open call is a nested route:
 * the list stays mounted while the user goes from one call to the next.
 */
export function CallsPage() {
  const { t } = useTranslation();
  const callId = useMatch(`${routes.calls}/:callId`)?.params.callId;
  const { search } = useLocation();
  const navigate = useNavigate();
  const { filters, query, setFilters } = useCallFilters();
  const { data, error, isLoading, isFetching, refetch } = useGetCallsQuery(query);

  // The selected call is part of the path; the filters stay in the query string.
  const selectCall = (id: string) => navigate({ pathname: `${routes.calls}/${id}`, search });

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader title={t('calls.title')} description={t('calls.description')} />
      {/* From xl the list and the open call stand side by side; below it the open call replaces the list. */}
      <div className={cn('grid items-start gap-4', callId && 'xl:grid-cols-[minmax(0,1fr)_28rem]')}>
        <Card className={cn('min-w-0', callId && 'hidden xl:flex')}>
          <CardContent className="grid min-w-0 gap-4 *:min-w-0">
            <CallFiltersBar filters={filters} onChange={setFilters} />
            {isLoading && <LoadingState label={t('common.loading')} />}
            {error && (
              <ErrorState
                title={t('common.errorTitle')}
                message={getErrorMessage(error, t('common.networkError'))}
                retryLabel={t('common.retry')}
                onRetry={refetch}
              />
            )}
            {data && !error && data.items.length === 0 && (
              <EmptyState title={t('calls.emptyTitle')} hint={t('calls.emptyHint')} />
            )}
            {data && !error && data.items.length > 0 && (
              <div className={cn('transition-opacity', isFetching && 'opacity-60')} aria-busy={isFetching}>
                <div className="md:hidden">
                  <CallsList calls={data.items} onSelect={selectCall} />
                </div>
                <div className="hidden md:block">
                  <CallsTable calls={data.items} selectedId={callId} onSelect={selectCall} />
                </div>
              </div>
            )}
          </CardContent>
          {data && !error && data.total > 0 && (
            <CardFooter className="flex-wrap justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {t('calls.pageInfo', { page: data.page, pages: pageCount, total: data.total })}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.page <= 1 || isFetching}
                  onClick={() => setFilters({ page: filters.page - 1 })}
                >
                  {t('calls.previous')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.page >= pageCount || isFetching}
                  onClick={() => setFilters({ page: filters.page + 1 })}
                >
                  {t('calls.next')}
                </Button>
              </div>
            </CardFooter>
          )}
        </Card>
        <Suspense fallback={<LoadingState label={t('common.loading')} />}>
          <Outlet />
        </Suspense>
      </div>
    </>
  );
}
