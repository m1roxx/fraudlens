import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';

import { sessionExpired, tokenStorage } from '@/shared/api';
import { env } from '@/shared/config';

export type RecordingState =
  | { status: 'idle' | 'loading' | 'error' }
  /** `url` is an object URL of the downloaded file; it lives as long as the hook shows this call. */
  | { status: 'ready'; url: string };

/**
 * Downloads the recording of a call. An `<audio src>` cannot send the access
 * token, so the file is fetched with it and handed to the player as a blob.
 */
export function useCallRecording(callId: string, enabled: boolean): RecordingState & { retry: () => void } {
  const dispatch = useDispatch();
  const [state, setState] = useState<RecordingState>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let url: string | undefined;

    (async () => {
      setState({ status: 'loading' });
      try {
        const token = tokenStorage.get();
        const response = await fetch(`${env.apiUrl}/calls/${encodeURIComponent(callId)}/audio`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          signal: controller.signal,
        });
        if (response.status === 401 && token) {
          tokenStorage.clear();
          dispatch(sessionExpired());
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        url = URL.createObjectURL(await response.blob());
        if (controller.signal.aborted) return;
        setState({ status: 'ready', url });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    })();

    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setState({ status: 'idle' });
    };
  }, [callId, enabled, attempt, dispatch]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}
