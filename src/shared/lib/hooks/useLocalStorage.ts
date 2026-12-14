import { useCallback, useState } from 'react';

/** State that is read from and written to localStorage through the given functions. */
export function useStoredState<T>(read: () => T, write: (value: T) => void) {
  const [value, setValue] = useState<T>(read);

  const update = useCallback(
    (next: T) => {
      write(next);
      setValue(next);
    },
    [write],
  );

  return [value, update] as const;
}
