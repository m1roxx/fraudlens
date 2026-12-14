import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/shared/api';
import { formatPercent } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { ErrorState, LoadingState } from '@/shared/ui/query-state';

import { useGetAnalyticsSummaryQuery } from '../api/analyticsApi';
import { BreakdownChart } from './BreakdownChart';
import { KpiCard } from './KpiCard';
import { TimelineChart } from './TimelineChart';

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { data, error, isLoading, isFetching, refetch } = useGetAnalyticsSummaryQuery();

  const scenarios = useMemo(
    () => data?.scenarios.map(({ scenario, count }) => ({ label: t(`call.scenario.${scenario}`), count })) ?? [],
    [data, t],
  );
  const languages = useMemo(
    () => data?.languages.map(({ language, count }) => ({ label: t(`call.language.${language}`), count })) ?? [],
    [data, t],
  );

  return (
    <>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.description')} />
      {isLoading && <LoadingState label={t('common.loading')} />}
      {/* An error hides the page only when there is nothing to show yet. */}
      {error && !data && (
        <ErrorState
          title={t('common.errorTitle')}
          message={getErrorMessage(error, t('common.networkError'))}
          retryLabel={t('common.retry')}
          onRetry={refetch}
        />
      )}
      {data && (
        <div className={cn('grid gap-4 transition-opacity', isFetching && 'opacity-60')} aria-busy={isFetching}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard label={t('dashboard.totalCalls')} value={data.totalCalls} hint={t('dashboard.totalCallsHint')} />
            <KpiCard
              label={t('dashboard.fraudDetected')}
              value={data.fraudDetected}
              hint={t('dashboard.fraudShare', {
                share: formatPercent(data.totalCalls ? data.fraudDetected / data.totalCalls : 0, i18n.language, 0),
              })}
            />
            <KpiCard
              label={t('dashboard.pendingReview')}
              value={data.pendingReview}
              hint={t('dashboard.reviewed', { value: data.reviewed })}
            />
            <KpiCard
              label={t('dashboard.avgDelay')}
              value={t('dashboard.seconds', { value: data.avgDetectionDelaySec })}
              hint={t('dashboard.avgDelayHint')}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.timelineTitle')}</CardTitle>
              <CardDescription>{t('dashboard.timelineDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <TimelineChart timeline={data.timeline} />
            </CardContent>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('dashboard.scenariosTitle')}</CardTitle>
                <CardDescription>{t('dashboard.scenariosDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <BreakdownChart data={scenarios} valueLabel={t('dashboard.calls')} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t('dashboard.languagesTitle')}</CardTitle>
                <CardDescription>{t('dashboard.languagesDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <BreakdownChart data={languages} valueLabel={t('dashboard.calls')} />
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
