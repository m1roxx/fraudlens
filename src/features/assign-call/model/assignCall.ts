import { createAsyncThunk } from '@reduxjs/toolkit';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

import { apiRequest, type Assignee, type AssignmentRequest, type CallSummary } from '@/shared/api';
import type { AppThunkDispatch } from '@/shared/lib/redux';

export interface AssignCallArgs {
  callId: string;
  /** Null takes the call back. */
  assignee: Assignee | null;
}

/** Gives a call to an analyst. What has to be refreshed afterwards is decided by the app listeners. */
export const assignCall = createAsyncThunk<
  CallSummary,
  AssignCallArgs,
  { dispatch: AppThunkDispatch; rejectValue: FetchBaseQueryError }
>('assign-call/assign', async ({ callId, assignee }, api) => {
  const body: AssignmentRequest = { assigneeId: assignee?.id ?? null };
  const { data, error } = await apiRequest<CallSummary>(
    { url: `/calls/${encodeURIComponent(callId)}/assignment`, method: 'PUT', body },
    api,
  );
  return error ? api.rejectWithValue(error) : data;
});
