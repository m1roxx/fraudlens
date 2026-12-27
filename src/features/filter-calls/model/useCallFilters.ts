import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import type { CallsQuery } from '@/entities/call';
import type { CallLanguage, ReviewStatus } from '@/shared/api';

const STATUSES: ReviewStatus[] = ['pending', 'confirmed_fraud', 'confirmed_legit'];
const LANGUAGES: CallLanguage[] = ['ru', 'kk', 'mixed'];
export const CALLS_PAGE_SIZE = 10;

export type CallFilters = Pick<CallsQuery, 'status' | 'language' | 'q' | 'page'>;

function oneOf<T extends string>(value: string | null, allowed: T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

/**
 * Filters of the call list, kept in the URL: a filtered list can be bookmarked
 * and shared, and the browser's Back button undoes a filter or a page. The search
 * text replaces the history entry, or Back would go through every pause in typing.
 */
export function useCallFilters() {
  const [params, setParams] = useSearchParams();

  const filters = useMemo<CallFilters>(
    () => ({
      status: oneOf(params.get('status'), STATUSES),
      language: oneOf(params.get('language'), LANGUAGES),
      q: params.get('q') ?? undefined,
      page: Math.max(1, Number(params.get('page')) || 1),
    }),
    [params],
  );

  const setFilters = useCallback(
    (patch: Partial<CallFilters>, { replace = 'q' in patch }: { replace?: boolean } = {}) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          // Any change of a filter returns to the first page.
          if (!('page' in patch)) next.delete('page');
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined || value === '' || (key === 'page' && value === 1)) next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );

  const query = useMemo<CallsQuery>(() => ({ ...filters, pageSize: CALLS_PAGE_SIZE }), [filters]);

  return { filters, query, setFilters };
}
