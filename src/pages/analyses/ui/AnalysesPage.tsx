import { ArrowRightIcon, FlaskIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { UploadRecordingForm } from '@/features/upload-recording';
import { AnalysisStatusBadge, useAnalyses } from '@/entities/analysis';
import { getErrorMessage } from '@/shared/api';
import { routes } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/query-state';

/** The analysers whose results need an explanation. */
const EXPLAINED = ['stub', 'text'] as const;

/** Container: the upload form and the user's analyses, refreshed while any of them is still running. */
export function AnalysesPage() {
  const { t, i18n } = useTranslation();
  const { data: jobs, isLoading, isError, error, refetch } = useAnalyses();

  return (
    <>
      <PageHeader title={t('analyses.title')} description={t('analyses.description')} />
      <div className="grid gap-4">
        {EXPLAINED.filter((name) => jobs?.some((job) => job.analyzer === name)).map((name) => (
          <Alert key={name}>
            <FlaskIcon weight="duotone" />
            <AlertTitle>{t(`analyses.${name}Title`)}</AlertTitle>
            <AlertDescription>{t(`analyses.${name}Body`)}</AlertDescription>
          </Alert>
        ))}
        <Card>
          <CardHeader>
            <CardTitle>{t('analyses.uploadTitle')}</CardTitle>
            <CardDescription>{t('analyses.uploadDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <UploadRecordingForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('analyses.listTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading && <LoadingState label={t('common.loading')} />}
            {isError && !jobs && (
              <ErrorState
                title={t('common.errorTitle')}
                message={getErrorMessage(error, t('common.networkError'))}
                retryLabel={t('common.retry')}
                onRetry={refetch}
              />
            )}
            {jobs?.length === 0 && <EmptyState title={t('analyses.empty')} hint={t('analyses.emptyHint')} />}
            {jobs && jobs.length > 0 && (
              <ul className="divide-y" aria-live="polite">
                {jobs.map((job) => (
                  <li key={job.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="truncate font-medium">{job.fileName}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDateTime(job.createdAt, i18n.language)}
                        {EXPLAINED.filter((name) => name === job.analyzer).map(
                          (name) => ` · ${t(`analyses.analyzer.${name}`)}`,
                        )}
                        {job.status === 'failed' && job.error && (
                          <span className="text-destructive"> · {job.error}</span>
                        )}
                      </p>
                    </div>
                    <AnalysisStatusBadge status={job.status} />
                    {job.callId && (
                      <Button asChild variant="outline" size="sm">
                        <Link to={`${routes.calls}/${encodeURIComponent(job.callId)}`}>
                          {t('analyses.openCall', { id: job.callId })}
                          <ArrowRightIcon />
                        </Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
