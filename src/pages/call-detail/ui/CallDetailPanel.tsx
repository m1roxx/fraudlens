import { ArrowLeftIcon, XIcon } from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ReviewActions } from '@/features/review-call';
import {
  RecordingPlayer,
  ReviewStatusBadge,
  ScoreBreakdown,
  Transcript,
  useGetCallQuery,
  type RecordingPlayerHandle,
} from '@/entities/call';
import { getErrorMessage } from '@/shared/api';
import { formatDateTime, formatDuration } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorState, LoadingState } from '@/shared/ui/query-state';
import { Separator } from '@/shared/ui/separator';

/** The open call: scores per modality, transcript and the review decision. */
export function CallDetailPanel({ callId, onClose }: { callId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { data: call, error, isLoading, refetch } = useGetCallQuery(callId);
  // The player and the transcript follow each other: the position marks the segment, a segment seeks.
  const player = useRef<RecordingPlayerHandle>(null);
  const [position, setPosition] = useState<{ callId: string; sec: number | null }>({ callId, sec: null });
  const currentSec = position.callId === callId ? position.sec : null;

  return (
    <Card>
      <CardHeader>
        {/* Below xl the panel replaces the list, so it offers the way back. */}
        <Button
          variant="ghost"
          size="sm"
          className="col-span-full -ml-2 justify-self-start xl:hidden"
          onClick={onClose}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t('calls.backToList')}
        </Button>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {callId}
          {call && <ReviewStatusBadge status={call.reviewStatus} />}
        </CardTitle>
        {call && (
          <CardDescription>
            {formatDateTime(call.startedAt, i18n.language)} · {formatDuration(call.durationSec)} ·{' '}
            {t(`call.language.${call.language}`)}
          </CardDescription>
        )}
        <CardAction className="hidden xl:block">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('common.close')}>
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-5">
        {isLoading && <LoadingState label={t('common.loading')} />}
        {error && !call && (
          <ErrorState
            title={t('common.errorTitle')}
            message={getErrorMessage(error, t('common.networkError'))}
            retryLabel={t('common.retry')}
            onRetry={refetch}
          />
        )}
        {call && (
          <>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">{t('calls.detail.verdict')}</dt>
                <dd className="font-medium">{t(`call.verdict.${call.predicted}`)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('calls.detail.scenario')}</dt>
                <dd className="font-medium">{t(`call.scenario.${call.scenario ?? 'unknown'}`)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('calls.detail.alertAfter')}</dt>
                <dd className="font-medium">
                  {call.detectionDelaySec === null
                    ? t('calls.detail.noAlert')
                    : t('dashboard.seconds', { value: call.detectionDelaySec })}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('calls.detail.reviewedBy')}</dt>
                <dd className="font-medium">{call.reviewedBy ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('calls.detail.assignee')}</dt>
                <dd className="font-medium">{call.assignee?.name ?? t('calls.detail.nobody')}</dd>
              </div>
            </dl>
            <Separator />
            <section className="grid gap-3">
              <h3 className="text-sm font-medium">{t('calls.detail.scores')}</h3>
              <ScoreBreakdown scores={call.scores} />
            </section>
            <Separator />
            <section className="grid gap-3">
              <h3 className="text-sm font-medium">{t('calls.detail.transcript')}</h3>
              {call.transcript.some((segment) => segment.risk !== null) && (
                <p className="text-xs text-muted-foreground">{t('calls.detail.riskNote')}</p>
              )}
              {call.transcript.every((segment) => segment.speaker === null) && (
                <p className="text-xs text-muted-foreground">{t('calls.detail.oneChannel')}</p>
              )}
              {call.hasRecording && (
                <RecordingPlayer
                  key={call.id}
                  ref={player}
                  callId={call.id}
                  onTimeChange={(sec) => setPosition({ callId: call.id, sec })}
                />
              )}
              <Transcript
                segments={call.transcript}
                currentSec={call.hasRecording ? currentSec : null}
                onSeek={call.hasRecording ? (sec) => player.current?.playFrom(sec) : undefined}
              />
            </section>
            <Separator />
            <section className="grid gap-3">
              <h3 className="text-sm font-medium">{t('calls.detail.decision')}</h3>
              <ReviewActions callId={call.id} status={call.reviewStatus} />
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}
