import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

import { apiRequest, type AnalystWorkload, type CallLanguage, type CallPage, type ReviewStatus } from '@/shared/api';
import type { AppThunkDispatch } from '@/shared/lib/redux';

/** The queue of the calls nobody is assigned to. */
export const UNASSIGNED = 'none';

export interface QueueQuery {
  /** The id of an analyst or `UNASSIGNED`. */
  assignee: string;
  status?: ReviewStatus;
  language?: CallLanguage;
  q?: string;
  page: number;
  pageSize: number;
}

type Status = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface AssignmentsState {
  queue: {
    status: Status;
    query: QueueQuery | null;
    /** The request whose answer is awaited. An answer to any other request is out of date. */
    requestId: string | null;
    page: CallPage | null;
    error: FetchBaseQueryError | null;
  };
  analysts: {
    status: Status;
    requestId: string | null;
    items: AnalystWorkload[] | null;
    error: FetchBaseQueryError | null;
  };
}

const initialState: AssignmentsState = {
  queue: { status: 'idle', query: null, requestId: null, page: null, error: null },
  analysts: { status: 'idle', requestId: null, items: null, error: null },
};

interface ThunkConfig {
  dispatch: AppThunkDispatch;
  rejectValue: FetchBaseQueryError;
}

/** The part of the state this slice owns. The type of the whole store is known only to the app layer. */
const ownState = (getState: () => unknown) => (getState() as { assignments: AssignmentsState }).assignments;

/**
 * One page of a queue. A new query makes the previous request useless, so the page aborts it.
 * There is no `condition` that skips a repeated query: an aborted request is still "loading"
 * for a moment, and the repeated one would be skipped with nothing left to answer it.
 */
export const fetchQueue = createAsyncThunk<CallPage, QueueQuery, ThunkConfig>(
  'assignments/fetchQueue',
  async (query, api) => {
    const { data, error } = await apiRequest<CallPage>({ url: '/calls', params: { ...query } }, api);
    return error ? api.rejectWithValue(error) : data;
  },
);

/** The analysts with their workload. It is never aborted, so a second request for the same list is skipped. */
export const fetchAnalysts = createAsyncThunk<AnalystWorkload[], { force?: boolean } | undefined, ThunkConfig>(
  'assignments/fetchAnalysts',
  async (_arg, api) => {
    const { data, error } = await apiRequest<AnalystWorkload[]>('/analysts', api);
    return error ? api.rejectWithValue(error) : data;
  },
  {
    // After an assignment the list being loaded may already be out of date: `force` asks again.
    condition: (arg, { getState }) => arg?.force || ownState(getState).analysts.status !== 'loading',
  },
);

/** Reads again what the page shows, after an assignment has changed it. */
export const refreshAssignments = () => (dispatch: AppThunkDispatch, getState: () => unknown) => {
  const { query } = ownState(getState).queue;
  void dispatch(fetchAnalysts({ force: true }));
  if (query) void dispatch(fetchQueue(query));
};

const unknownError = (message?: string): FetchBaseQueryError => ({
  status: 'CUSTOM_ERROR',
  error: message ?? 'Unknown error',
});

export const assignmentsSlice = createSlice({
  name: 'assignments',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchQueue.pending, ({ queue }, { meta }) => {
        // The rows of one analyst must not be shown, even dimmed, under the name of another.
        if (queue.query?.assignee !== meta.arg.assignee) queue.page = null;
        queue.status = 'loading';
        queue.query = meta.arg;
        queue.requestId = meta.requestId;
        queue.error = null;
      })
      .addCase(fetchQueue.fulfilled, ({ queue }, { meta, payload }) => {
        if (queue.requestId !== meta.requestId) return;
        queue.status = 'succeeded';
        queue.requestId = null;
        queue.page = payload;
      })
      .addCase(fetchQueue.rejected, ({ queue }, { meta, payload, error }) => {
        if (queue.requestId !== meta.requestId) return;
        queue.requestId = null;
        // Aborted and not replaced by another request: the user has left the page.
        queue.status = meta.aborted ? 'idle' : 'failed';
        queue.error = meta.aborted ? null : (payload ?? unknownError(error.message));
      })
      .addCase(fetchAnalysts.pending, ({ analysts }, { meta }) => {
        analysts.status = 'loading';
        analysts.requestId = meta.requestId;
        analysts.error = null;
      })
      .addCase(fetchAnalysts.fulfilled, ({ analysts }, { meta, payload }) => {
        if (analysts.requestId !== meta.requestId) return;
        analysts.status = 'succeeded';
        analysts.items = payload;
      })
      .addCase(fetchAnalysts.rejected, ({ analysts }, { meta, payload, error }) => {
        if (analysts.requestId !== meta.requestId) return;
        analysts.status = 'failed';
        analysts.error = payload ?? unknownError(error.message);
      });
  },
  selectors: {
    selectQueue: (state) => state.queue,
    selectAnalysts: (state) => state.analysts,
  },
});

export const { selectQueue, selectAnalysts } = assignmentsSlice.selectors;
