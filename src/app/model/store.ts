import { combineSlices, configureStore, type UnknownAction } from '@reduxjs/toolkit';

import { assignmentsSlice } from '@/entities/assignment';
import { notificationsSlice } from '@/entities/notification';
import { loggedOut, sessionSlice } from '@/entities/session';
import { baseApi, sessionExpired } from '@/shared/api';

import { createAppListeners } from './listeners';

const combinedReducer = combineSlices(baseApi, sessionSlice, notificationsSlice, assignmentsSlice);

export type RootState = ReturnType<typeof combinedReducer>;

/** When the session ends, the whole state starts from scratch. */
const rootReducer = (state: RootState | undefined, action: UnknownAction): RootState =>
  combinedReducer(loggedOut.match(action) || sessionExpired.match(action) ? undefined : state, action);

/** A factory instead of a singleton, so every test gets its own store. */
export function createAppStore() {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().prepend(createAppListeners()).concat(baseApi.middleware),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
