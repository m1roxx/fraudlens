import { useImperativeHandle, useRef, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useCallRecording } from '../model/useCallRecording';

export interface RecordingPlayerHandle {
  /** Jumps to the second and starts playing. */
  playFrom: (sec: number) => void;
}

interface RecordingPlayerProps {
  callId: string;
  ref?: Ref<RecordingPlayerHandle>;
  /** Called with the position in seconds while it changes, and with null when there is nothing to follow. */
  onTimeChange?: (sec: number | null) => void;
}

/** Plays the recording of a call with the browser's own audio controls. */
export function RecordingPlayer({ callId, ref, onTimeChange }: RecordingPlayerProps) {
  const { t } = useTranslation();
  const recording = useCallRecording(callId, true);
  const audio = useRef<HTMLAudioElement>(null);

  useImperativeHandle(ref, () => ({
    playFrom: (sec) => {
      const element = audio.current;
      if (!element) return;
      element.currentTime = sec;
      // The browser may refuse to start; the position is set either way.
      void element.play().catch(() => {});
    },
  }));

  if (recording.status === 'error') {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        {t('call.recordingError')}
        <Button variant="outline" size="sm" onClick={recording.retry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  if (recording.status !== 'ready') {
    return <Skeleton className="h-10 w-full rounded-full" role="status" aria-label={t('common.loading')} />;
  }
  return (
    <audio
      ref={audio}
      src={recording.url}
      controls
      preload="metadata"
      className="h-10 w-full"
      aria-label={t('call.recording')}
      onTimeUpdate={(event) => onTimeChange?.(event.currentTarget.currentTime)}
      onEnded={() => onTimeChange?.(null)}
    />
  );
}
