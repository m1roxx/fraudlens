import { PlayIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import type { TranscriptSegment } from '@/shared/api';
import { formatDuration } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';

import { ALERT_THRESHOLD } from '../lib/risk';
import { RiskBadge } from './RiskBadge';

interface TranscriptProps {
  segments: TranscriptSegment[];
  /** Position of the playback in seconds; the segment being spoken is marked. */
  currentSec?: number | null;
  /** With a recording, the time of a segment becomes a button that plays from it. */
  onSeek?: (offsetSec: number) => void;
}

/** Index of the segment that is being spoken at the given second. */
export function findActiveSegment(segments: TranscriptSegment[], currentSec: number | null | undefined): number {
  if (currentSec === null || currentSec === undefined) return -1;
  return segments.findLastIndex((segment) => segment.offsetSec <= currentSec);
}

/**
 * The transcript of a call. Segments with a key fraud phrase are highlighted. If the analyser
 * calculates the risk after every segment, it is shown, and the first one above the threshold is the alert.
 */
export function Transcript({ segments, currentSec, onSeek }: TranscriptProps) {
  const { t } = useTranslation();
  const active = findActiveSegment(segments, currentSec);
  const alert = segments.findIndex(({ risk }) => risk !== null && risk >= ALERT_THRESHOLD);
  return (
    <ol className="grid gap-2">
      {segments.map((segment, index) => {
        const time = formatDuration(segment.offsetSec);
        return (
          <li
            key={`${segment.offsetSec}-${segment.speaker}`}
            aria-current={index === active ? 'true' : undefined}
            className={cn(
              'rounded-lg border px-3 py-2 text-sm transition-shadow',
              segment.flagged ? 'border-destructive/40 bg-destructive/5' : 'border-transparent bg-muted/50',
              index === active && 'ring-2 ring-ring',
            )}
          >
            <div className="mb-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {onSeek ? (
                <button
                  type="button"
                  onClick={() => onSeek(segment.offsetSec)}
                  aria-label={t('call.playFrom', { time })}
                  className="-mx-1 inline-flex items-center gap-1 rounded px-1 tabular-nums underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <PlayIcon weight="fill" className="size-2.5" />
                  {time}
                </button>
              ) : (
                <span className="tabular-nums">{time}</span>
              )}
              {segment.speaker && <span>{t(`call.speaker.${segment.speaker}`)}</span>}
              {segment.flagged && <span className="font-medium text-destructive">{t('call.keyPhrase')}</span>}
              {index === alert && <span className="font-medium text-destructive">{t('call.alert')}</span>}
              {segment.risk !== null && <RiskBadge score={segment.risk} className="ml-auto" />}
            </div>
            <p>{segment.text}</p>
          </li>
        );
      })}
    </ol>
  );
}
