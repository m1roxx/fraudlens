import { baseApi, type AnalyticsSummary } from '@/shared/api';

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAnalyticsSummary: build.query<AnalyticsSummary, void>({
      query: () => '/analytics/summary',
      // Invalidated by the review-call feature, which knows nothing about this page.
      providesTags: ['Analytics'],
    }),
  }),
});

export const { useGetAnalyticsSummaryQuery } = analyticsApi;
