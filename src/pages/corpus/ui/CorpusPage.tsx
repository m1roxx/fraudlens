import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage, type CorpusDialogue } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

import { useGetCorpusQuery } from '../api/corpusApi';
import { computeEarlyDetection, computeMetrics } from '../lib/metrics';
import {
  filterRows,
  NO_FILTERS,
  sortRows,
  toRows,
  type CorpusFilters,
  type Sorting,
  type SortKey,
  type TurnRow,
} from '../lib/rows';
import { CorpusToolbar } from './CorpusToolbar';
import { DialoguePanel } from './DialoguePanel';
import { MetricsCards } from './MetricsCards';
import { TurnsTable } from './TurnsTable';

// The chart library is the largest part of the page: the table does not wait for it.
const EarlyDetectionChart = lazy(() =>
  import('./EarlyDetectionChart').then((module) => ({ default: module.EarlyDetectionChart })),
);

/** One array for all renders without data, so that the memoised values stay the same. */
const NO_DIALOGUES: CorpusDialogue[] = [];

export function CorpusPage() {
  const { t } = useTranslation();
  const { data, error, isLoading, refetch } = useGetCorpusQuery();
  const [filters, setFilters] = useState<CorpusFilters>(NO_FILTERS);
  const [sorting, setSorting] = useState<Sorting>({ key: 'position', descending: false });
  const [threshold, setThreshold] = useState(0.5);
  const [selected, setSelected] = useState<TurnRow>();

  const dialogues = data?.dialogues ?? NO_DIALOGUES;
  // The decision of the model is a filter only when one is chosen. Otherwise the threshold
  // does not change the list, and moving the slider must not filter and sort it again.
  const filterThreshold = filters.outcome === 'all' ? 0 : threshold;
  const allRows = useMemo(() => toRows(dialogues), [dialogues]);
  const filteredRows = useMemo(() => filterRows(allRows, filters, filterThreshold), [allRows, filters, filterThreshold]);
  const rows = useMemo(() => sortRows(filteredRows, sorting), [filteredRows, sorting]);
  const metrics = useMemo(() => computeMetrics(dialogues, threshold), [dialogues, threshold]);
  const early = useMemo(() => computeEarlyDetection(dialogues, threshold), [dialogues, threshold]);

  // Stable callbacks: without them the memoised children would get new props on every render.
  const changeFilters = useCallback(
    (patch: Partial<CorpusFilters>) => setFilters((current) => ({ ...current, ...patch })),
    [],
  );
  const sortBy = useCallback(
    (key: SortKey) =>
      setSorting((current) => ({
        key,
        descending: current.key === key ? !current.descending : key !== 'position',
      })),
    [],
  );

  return (
    <>
      <PageHeader title={t('corpus.title')} description={t('corpus.description')} />
      {isLoading && <LoadingState label={t('common.loading')} />}
      {error && (
        <ErrorState
          title={t('common.errorTitle')}
          message={getErrorMessage(error, t('common.networkError'))}
          retryLabel={t('common.retry')}
          onRetry={refetch}
        />
      )}
      {data && dialogues.length === 0 && <EmptyState title={t('corpus.noCorpus')} hint={t('corpus.noCorpusHint')} />}
      {dialogues.length > 0 && (
        <div className="grid gap-4 *:min-w-0">
          <Alert>
            <AlertDescription>{t('corpus.synthetic')}</AlertDescription>
          </Alert>
          <MetricsCards metrics={metrics} />
          <Card>
            <CardHeader>
              <CardTitle>{t('corpus.early.title')}</CardTitle>
              <CardDescription>{t('corpus.early.description')}</CardDescription>
            </CardHeader>
            <CardContent>
              {/* As high as the chart, so that the table below does not jump. */}
              <Suspense fallback={<div className="h-56" />}>
                <EarlyDetectionChart points={early} />
              </Suspense>
            </CardContent>
          </Card>
          <div className={selected ? 'grid items-start gap-4 *:min-w-0 xl:grid-cols-[minmax(0,1fr)_24rem]' : undefined}>
            <Card>
              <CardContent className="grid gap-4 *:min-w-0">
                <CorpusToolbar
                  filters={filters}
                  onFiltersChange={changeFilters}
                  threshold={threshold}
                  onThresholdChange={setThreshold}
                />
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {t('corpus.rowCount', { shown: rows.length, total: allRows.length })}
                </p>
                {rows.length === 0 ? (
                  <EmptyState title={t('corpus.emptyTitle')} hint={t('corpus.emptyHint')} />
                ) : (
                  <TurnsTable
                    rows={rows}
                    threshold={threshold}
                    sorting={sorting}
                    selectedId={selected?.id}
                    onSort={sortBy}
                    onSelect={setSelected}
                  />
                )}
              </CardContent>
            </Card>
            {selected && (
              <DialoguePanel
                dialogue={selected.dialogue}
                position={selected.position}
                threshold={threshold}
                onClose={() => setSelected(undefined)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
