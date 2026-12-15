import { analysisApi, useGetAnalysesQuery } from '../api/analysisApi';
import { isFinished } from '../lib/status';

const POLL_MS = 2000;

/** The user's analyses. The list is polled only while one of them is still running. */
export function useAnalyses() {
  const { data: cached } = analysisApi.endpoints.getAnalyses.useQueryState();
  const waiting = cached?.some((job) => !isFinished(job)) ?? false;
  return useGetAnalysesQuery(undefined, { pollingInterval: waiting ? POLL_MS : 0 });
}
