import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';

import { AssigneeSelect } from '@/features/assign-call';
import { CallFiltersBar, useCallFilters } from '@/features/filter-calls';
import { fetchQueue, selectAnalysts, selectQueue, UNASSIGNED, type QueueQuery } from '@/entities/assignment';
import { ReviewStatusBadge, RiskBadge } from '@/entities/call';
import { getErrorMessage } from '@/shared/api';
import { routes } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format';
import { useAppDispatch } from '@/shared/lib/redux';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/shared/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

/**
 * The nested route: the calls of one analyst, or of nobody without `:analystId`.
 * The address is the only source of the query. Every change of it aborts the request in flight.
 */
export function AssignmentQueue() {
  const { t, i18n } = useTranslation();
  const { analystId } = useParams();
  const dispatch = useAppDispatch();
  const { filters, query: callsQuery, setFilters } = useCallFilters();
  const analysts = useSelector(selectAnalysts);
  const queue = useSelector(selectQueue);

  const assignee = analystId ?? UNASSIGNED;
  const query = useMemo<QueueQuery>(() => ({ ...callsQuery, assignee }), [callsQuery, assignee]);

  useEffect(() => {
    const request = dispatch(fetchQueue(query));
    return () => request.abort();
  }, [dispatch, query]);

  // Before the first request of this route the store still holds the previous queue.
  const isThisQueue = queue.query?.assignee === assignee;
  const page = isThisQueue ? queue.page : null;
  const error = isThisQueue ? queue.error : null;
  const isLoading = queue.status === 'loading';
  const pageCount = page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1;

  // The last call of the last page was given away: go to the page that is the last one now.
  const lastPage = page && page.items.length === 0 && page.total > 0 ? pageCount : null;
  useEffect(() => {
    if (lastPage !== null) setFilters({ page: lastPage }, { replace: true });
  }, [lastPage, setFilters]);

  const analyst = analysts.items?.find(({ id }) => id === analystId);
  if (analystId && analysts.items && !analyst) {
    return (
      <Card>
        <EmptyState title={t('assignments.unknownAnalyst')} hint={t('assignments.unknownHint')} />
      </Card>
    );
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          {analystId ? t('assignments.queueTitle', { name: analyst?.name ?? '…' }) : t('assignments.unassigned')}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <CallFiltersBar filters={filters} onChange={setFilters} />
        {!page && !error && <LoadingState label={t('common.loading')} />}
        {error && (
          <ErrorState
            title={t('common.errorTitle')}
            message={getErrorMessage(error, t('common.networkError'))}
            retryLabel={t('common.retry')}
            onRetry={() => void dispatch(fetchQueue(query))}
          />
        )}
        {page && !error && page.total === 0 && (
          <EmptyState title={t('calls.emptyTitle')} hint={t('calls.emptyHint')} />
        )}
        {page && !error && page.items.length > 0 && (
          <ul className={cn('divide-y transition-opacity', isLoading && 'opacity-60')} aria-busy={isLoading}>
            {page.items.map((call) => (
              <li key={call.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-44">
                  <Link
                    to={`${routes.calls}/${encodeURIComponent(call.id)}`}
                    className="font-medium tabular-nums underline-offset-4 hover:underline"
                  >
                    {call.id}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(call.startedAt, i18n.language)} · {t(`call.language.${call.language}`)}
                  </p>
                </div>
                <RiskBadge score={call.scores.fused} />
                <ReviewStatusBadge status={call.reviewStatus} />
                <AssigneeSelect call={call} analysts={analysts.items ?? []} className="w-full sm:w-52" />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {page && !error && page.total > 0 && (
        <CardFooter className="flex-wrap justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {t('calls.pageInfo', { page: page.page, pages: pageCount, total: page.total })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page <= 1 || isLoading}
              onClick={() => setFilters({ page: filters.page - 1 })}
            >
              {t('calls.previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page >= pageCount || isLoading}
              onClick={() => setFilters({ page: filters.page + 1 })}
            >
              {t('calls.next')}
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  );
}
