import { callApi } from '@/entities/call';
import { baseApi, type CallDetail, type ReviewStatus, type Verdict } from '@/shared/api';

export interface ReviewCallArgs {
  id: string;
  label: Verdict;
}

const STATUS_BY_LABEL: Record<Verdict, ReviewStatus> = {
  fraud: 'confirmed_fraud',
  legit: 'confirmed_legit',
};

export const reviewCallApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    reviewCall: build.mutation<CallDetail, ReviewCallArgs>({
      query: ({ id, label }) => ({ url: `/calls/${encodeURIComponent(id)}/review`, method: 'POST', body: { label } }),
      // After a successful review the list (the call may leave the current
      // filter) and the dashboard numbers are refetched. A failed review
      // invalidates nothing, because the optimistic update is rolled back.
      invalidatesTags: (_result, error) => (error ? [] : [{ type: 'Call', id: 'LIST' }, 'Analytics']),
      /**
       * Optimistic update: the new status appears at once in the open call and
       * in every cached page of the list that contains it. If the request
       * fails, every patch is undone and the UI returns to the server state.
       */
      onQueryStarted: async ({ id, label }, { dispatch, getState, queryFulfilled }) => {
        const status = STATUS_BY_LABEL[label];
        const patches = [
          dispatch(
            callApi.util.updateQueryData('getCall', id, (draft) => {
              draft.reviewStatus = status;
            }),
          ),
        ];
        for (const entry of callApi.util.selectInvalidatedBy(getState(), [{ type: 'Call', id }])) {
          if (entry.endpointName !== 'getCalls') continue;
          patches.push(
            dispatch(
              callApi.util.updateQueryData('getCalls', entry.originalArgs, (draft) => {
                const call = draft.items.find((item) => item.id === id);
                if (call) call.reviewStatus = status;
              }),
            ),
          );
        }
        try {
          const { data } = await queryFulfilled;
          dispatch(callApi.util.updateQueryData('getCall', id, () => data));
        } catch {
          for (const patch of patches) patch.undo();
        }
      },
    }),
  }),
});

export const { useReviewCallMutation } = reviewCallApi;
