import type { AnalysisJob } from '@/shared/api';

/** A finished job no longer changes: it either produced a call or failed. */
export function isFinished(job: Pick<AnalysisJob, 'status'>): boolean {
  return job.status === 'done' || job.status === 'failed';
}
