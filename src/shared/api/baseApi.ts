import { createAction } from '@reduxjs/toolkit';
import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';

import { env } from '@/shared/config';

import { tokenStorage } from './tokenStorage';

/** Dispatched when the server rejects a stored token. Upper layers decide what to do with it. */
export const sessionExpired = createAction('api/sessionExpired');

/** Dispatched when the server refuses the role of the user, which the interface should not have let happen. */
export const accessDenied = createAction('api/accessDenied');

const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.apiUrl,
  prepareHeaders: (headers) => {
    const token = tokenStorage.get();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

/** Sends the token and reports a lost session or a refused role. Every request of the app goes through it. */
export const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extraOptions) => {
  const hadToken = tokenStorage.get() !== null;
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401 && hadToken) {
    tokenStorage.clear();
    api.dispatch(sessionExpired());
  }
  if (result.error?.status === 403) api.dispatch(accessDenied());
  return result;
};

/**
 * The single RTK Query API of the app. It has no endpoints of its own:
 * every slice adds its endpoints with `baseApi.injectEndpoints`, so the code
 * of an endpoint is loaded together with the slice that uses it.
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Me', 'Users', 'Call', 'Analysis', 'Analytics', 'Experiments', 'Corpus', 'Notification'],
  endpoints: () => ({}),
});
