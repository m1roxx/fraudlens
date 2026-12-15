import { baseApi, type AnalysisJob } from '@/shared/api';

export const analysisApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** Analyses requested by the current user, newest first. */
    getAnalyses: build.query<AnalysisJob[], void>({
      query: () => '/analyses',
      providesTags: ['Analysis'],
    }),
  }),
});

export const { useGetAnalysesQuery } = analysisApi;
