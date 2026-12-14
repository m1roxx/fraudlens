import { FlaskIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/shared/api';
import { cn } from '@/shared/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { ErrorState, LoadingState } from '@/shared/ui/query-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { useGetExperimentsQuery } from '../api/experimentsApi';
import { findBest, METRIC_KEYS, METRICS, type MetricKey } from '../lib/metrics';
import { ModelComparisonChart } from './ModelComparisonChart';
import { StreamingChart } from './StreamingChart';

export function ExperimentsPage() {
  const { t } = useTranslation();
  const { data, error, isLoading, refetch } = useGetExperimentsQuery();
  const [metric, setMetric] = useState<MetricKey>('f1');

  return (
    <>
      <PageHeader title={t('experiments.title')} description={t('experiments.description')} />
      {isLoading && <LoadingState label={t('common.loading')} />}
      {error && !data && (
        <ErrorState
          title={t('common.errorTitle')}
          message={getErrorMessage(error, t('common.networkError'))}
          retryLabel={t('common.retry')}
          onRetry={refetch}
        />
      )}
      {data && (
        <div className="grid gap-4">
          {data.synthetic && (
            <Alert>
              <FlaskIcon weight="duotone" />
              <AlertTitle>{t('experiments.syntheticTitle')}</AlertTitle>
              <AlertDescription>{t('experiments.syntheticBody')}</AlertDescription>
            </Alert>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{t('experiments.comparisonTitle')}</CardTitle>
              <CardDescription>
                {t(METRICS[metric].higherIsBetter ? 'experiments.higherIsBetter' : 'experiments.lowerIsBetter')}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Tabs value={metric} onValueChange={(value) => setMetric(value as MetricKey)}>
                <TabsList>
                  {METRIC_KEYS.map((key) => (
                    <TabsTrigger key={key} value={key}>
                      {t(`experiments.metric.${key}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <ModelComparisonChart models={data.models} metric={metric} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('experiments.tableTitle')}</CardTitle>
              <CardDescription>{t('experiments.tableDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('experiments.modelColumn')}</TableHead>
                    {METRIC_KEYS.map((key) => (
                      <TableHead key={key} className="text-right">
                        {t(`experiments.metric.${key}`)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.models.map((model) => (
                    <TableRow key={model.id}>
                      <TableCell className="font-medium">{t(`experiments.model.${model.id}`)}</TableCell>
                      {METRIC_KEYS.map((key) => (
                        <TableCell
                          key={key}
                          className={cn('text-right tabular-nums', findBest(data.models, key) === model.id && 'font-semibold')}
                        >
                          {METRICS[key].format(model[key])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('experiments.streamingTitle')}</CardTitle>
              <CardDescription>{t('experiments.streamingDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <StreamingChart points={data.streaming} />
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
