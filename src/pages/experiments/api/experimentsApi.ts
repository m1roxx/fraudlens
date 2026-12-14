import { baseApi, type ExperimentsReport } from '@/shared/api';

export const experimentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getExperiments: build.query<ExperimentsReport, void>({
      query: () => '/experiments',
      providesTags: ['Experiments'],
    }),
  }),
});

export const { useGetExperimentsQuery } = experimentsApi;
