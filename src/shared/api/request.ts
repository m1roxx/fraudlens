import type { FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

import type { AppThunkDispatch } from '@/shared/lib/redux';

import { baseQuery } from './baseApi';

interface ThunkContext {
  signal: AbortSignal;
  dispatch: AppThunkDispatch;
  getState: () => unknown;
}

export type ApiResult<T> = { data: T; error?: undefined } | { data?: undefined; error: FetchBaseQueryError };

/**
 * A request for `createAsyncThunk`. It shares the base query with RTK Query, so the token,
 * the expired session and the refused role are handled in one place.
 */
export async function apiRequest<T>(
  args: string | FetchArgs,
  { signal, dispatch, getState }: ThunkContext,
): Promise<ApiResult<T>> {
  const result = await baseQuery(
    args,
    { signal, dispatch, getState, abort: () => {}, extra: undefined, endpoint: 'thunk', type: 'query' },
    {},
  );
  return result.error ? { error: result.error } : { data: result.data as T };
}
