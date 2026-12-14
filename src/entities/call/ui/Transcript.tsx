import { useTranslation } from 'react-i18next';

import type { TranscriptSegment } from '@/shared/api';
import { formatDuration } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';

/** The transcript of a call. Segments with a key fraud phrase are highlighted. */
export function Transcript({ segments }: { segments: TranscriptSegment[] }) {
  const { t } = useTranslation();
  return (
    <ol className="grid gap-2">
      {segments.map((segment) => (
        <li
          key={`${segment.offsetSec}-${segment.speaker}`}
          className={cn(
            'rounded-lg border px-3 py-2 text-sm',
            segment.flagged ? 'border-destructive/40 bg-destructive/5' : 'border-transparent bg-muted/50',
          )}
        >
          <div className="mb-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">{formatDuration(segment.offsetSec)}</span>
            <span>{t(`call.speaker.${segment.speaker}`)}</span>
            {segment.flagged && <span className="font-medium text-destructive">{t('call.keyPhrase')}</span>}
          </div>
          <p>{segment.text}</p>
        </li>
      ))}
    </ol>
  );
}
