import { createListenerMiddleware } from '@reduxjs/toolkit';
import { toast } from 'sonner';

import { reviewCallApi } from '@/features/review-call';
import { notificationAdded } from '@/entities/notification';
import { baseApi, sessionExpired } from '@/shared/api';
import { i18n } from '@/shared/i18n';

/**
 * Communication between slices that must not know about each other.
 * A slice only reports what happened (an action); the reaction that involves
 * another slice is described here, in the one layer that sees them all.
 */
export function createAppListeners() {
  const listeners = createListenerMiddleware();

  // review-call -> notification: every review leaves a record in the inbox.
  listeners.startListening({
    matcher: reviewCallApi.endpoints.reviewCall.matchFulfilled,
    effect: (action, api) => {
      const { id, label } = action.meta.arg.originalArgs;
      const body = i18n.t(label === 'fraud' ? 'review.doneFraud' : 'review.doneLegit', { id });
      api.dispatch(notificationAdded({ kind: 'success', title: i18n.t('review.doneTitle'), body }));
      toast.success(body);
    },
  });

  listeners.startListening({
    matcher: reviewCallApi.endpoints.reviewCall.matchRejected,
    effect: (action, api) => {
      const body = i18n.t('review.failedBody', { id: action.meta.arg.originalArgs.id });
      api.dispatch(notificationAdded({ kind: 'error', title: i18n.t('review.failedTitle'), body }));
      toast.error(body);
    },
  });

  // The server rejected the token: drop the cached data of the previous user.
  listeners.startListening({
    actionCreator: sessionExpired,
    effect: (_action, api) => {
      api.dispatch(baseApi.util.resetApiState());
      toast.error(i18n.t('auth.sessionExpired'));
    },
  });

  return listeners.middleware;
}
