import { baseApi, type Corpus } from '@/shared/api';

export const corpusApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCorpus: build.query<Corpus, void>({
      query: () => '/corpus',
      providesTags: ['Corpus'],
    }),
  }),
});

export const { useGetCorpusQuery } = corpusApi;
