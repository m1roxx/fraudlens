export const env = {
  /** Base URL of the API. Point it at a real backend with VITE_API_URL. */
  apiUrl: import.meta.env.VITE_API_URL ?? '/api/v1',
  /** The MSW mock answers the API unless VITE_API_MOCK is "false". */
  useMockApi: import.meta.env.VITE_API_MOCK !== 'false',
} as const;
