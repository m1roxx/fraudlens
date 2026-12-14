import { baseApi, type CallDetail, type CallLanguage, type CallPage, type ReviewStatus } from '@/shared/api';

export interface CallsQuery {
  status?: ReviewStatus;
  language?: CallLanguage;
  q?: string;
  page: number;
  pageSize: number;
}

export const callApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCalls: build.query<CallPage, CallsQuery>({
      query: (params) => ({ url: '/calls', params }),
      providesTags: (result) => [
        { type: 'Call', id: 'LIST' },
        ...(result?.items.map((call) => ({ type: 'Call' as const, id: call.id })) ?? []),
      ],
    }),
    getCall: build.query<CallDetail, string>({
      query: (id) => `/calls/${encodeURIComponent(id)}`,
      providesTags: (_result, _error, id) => [{ type: 'Call', id }],
    }),
  }),
});

export const { useGetCallsQuery, useGetCallQuery } = callApi;
