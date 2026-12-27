import { createListenerMiddleware } from '@reduxjs/toolkit';
import { toast } from 'sonner';

import { assignCall } from '@/features/assign-call';
import { changeUserRoleApi } from '@/features/change-user-role';
import { reviewCallApi } from '@/features/review-call';
import { uploadRecordingApi } from '@/features/upload-recording';
import { analysisApi, isFinished } from '@/entities/analysis';
import { refreshAssignments } from '@/entities/assignment';
import { notificationAdded } from '@/entities/notification';
import { accessDenied, baseApi, sessionExpired, type AnalysisJob } from '@/shared/api';
import { i18n } from '@/shared/i18n';
import type { AppThunkDispatch } from '@/shared/lib/redux';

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

  // upload-recording -> call, dashboard, notification: a finished analysis adds a
  // call to the corpus, so everything that shows the corpus is refetched. The
  // jobs seen unfinished are remembered, and the reaction happens once, when
  // the polled list first shows them finished.
  const running = new Set<string>();
  const follow = (job: AnalysisJob, dispatch: (action: ReturnType<typeof baseApi.util.invalidateTags>) => unknown) => {
    if (!isFinished(job)) {
      running.add(job.id);
      return;
    }
    if (!running.delete(job.id)) return;
    dispatch(baseApi.util.invalidateTags([{ type: 'Call', id: 'LIST' }, 'Analytics', 'Notification']));
    if (job.status === 'done') {
      toast.success(i18n.t('analyses.doneBody', { file: job.fileName, id: job.callId }));
    } else {
      toast.error(job.error ?? i18n.t('analyses.failedBody', { file: job.fileName }));
    }
  };

  listeners.startListening({
    matcher: uploadRecordingApi.endpoints.submitAnalysis.matchFulfilled,
    effect: (action, api) => {
      // A job is counted as running from the upload, even if the server finished it at once.
      running.add(action.payload.id);
      follow(action.payload, api.dispatch);
    },
  });

  listeners.startListening({
    matcher: analysisApi.endpoints.getAnalyses.matchFulfilled,
    effect: (action, api) => {
      for (const job of action.payload) follow(job, api.dispatch);
    },
  });

  // change-user-role -> toast: the feature only sends the request.
  listeners.startListening({
    matcher: changeUserRoleApi.endpoints.changeUserRole.matchFulfilled,
    effect: (action) => {
      const { name, role } = action.meta.arg.originalArgs;
      toast.success(i18n.t('users.roleChanged', { name, role: i18n.t(`role.${role}`) }));
    },
  });

  listeners.startListening({
    matcher: changeUserRoleApi.endpoints.changeUserRole.matchRejected,
    effect: (action) => {
      toast.error(i18n.t('users.roleFailed', { name: action.meta.arg.originalArgs.name }));
    },
  });

  // assign-call -> assignment, call: the queues are thunks of their own, the calls are in the RTK Query cache.
  listeners.startListening({
    actionCreator: assignCall.fulfilled,
    effect: (action, api) => {
      const { callId: id, assignee } = action.meta.arg;
      (api.dispatch as AppThunkDispatch)(refreshAssignments());
      api.dispatch(
        baseApi.util.invalidateTags([
          { type: 'Call', id: 'LIST' },
          { type: 'Call', id },
        ]),
      );
      toast.success(
        assignee
          ? i18n.t('assignments.done', { id, name: assignee.name })
          : i18n.t('assignments.takenBack', { id }),
      );
    },
  });

  listeners.startListening({
    actionCreator: assignCall.rejected,
    effect: (action) => {
      toast.error(i18n.t('assignments.failed', { id: action.meta.arg.callId }));
    },
  });

  // The server refused the role, so the interface has an old one: an administrator has changed it.
  // With the new role the navigation and the route guards close what is no longer open.
  listeners.startListening({
    actionCreator: accessDenied,
    effect: (_action, api) => {
      api.dispatch(baseApi.util.invalidateTags(['Me']));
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
