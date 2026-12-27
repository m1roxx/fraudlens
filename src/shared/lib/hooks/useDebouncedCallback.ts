import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Calls `callback` once the calls have stopped for `delayMs`. It is always the callback of the
 * latest render that runs, so it never works with values from the moment the timer was set.
 */
export function useDebouncedCallback<Args extends unknown[]>(callback: (...args: Args) => void, delayMs = 300) {
  const latest = useRef(callback);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    latest.current = callback;
  }, [callback]);

  const cancel = useCallback(() => clearTimeout(timer.current), []);
  useEffect(() => cancel, [cancel]);

  const run = useCallback(
    (...args: Args) => {
      cancel();
      timer.current = setTimeout(() => latest.current(...args), delayMs);
    },
    [cancel, delayMs],
  );

  return useMemo(() => ({ run, cancel }), [run, cancel]);
}
