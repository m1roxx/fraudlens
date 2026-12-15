import { baseApi, type AnalysisJob, type CallLanguage } from '@/shared/api';

export interface UploadRecordingArgs {
  file: File;
  /** A hint for the analyser; without it the language is detected. */
  language?: CallLanguage;
}

export const uploadRecordingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    submitAnalysis: build.mutation<AnalysisJob, UploadRecordingArgs>({
      query: ({ file, language }) => {
        const body = new FormData();
        body.append('file', file);
        if (language) body.append('language', language);
        return { url: '/analyses', method: 'POST', body };
      },
      invalidatesTags: (_result, error) => (error ? [] : ['Analysis']),
    }),
  }),
});

export const { useSubmitAnalysisMutation } = uploadRecordingApi;
