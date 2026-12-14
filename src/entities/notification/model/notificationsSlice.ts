import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';

import type { Notification } from '@/shared/api';

/**
 * Notifications raised inside the app (for example after a review), as opposed
 * to the ones that come from the server. They live only until the page reloads.
 */
export interface NotificationsState {
  local: Notification[];
}

const initialState: NotificationsState = { local: [] };

export const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    notificationAdded: {
      reducer: (state, action: PayloadAction<Notification>) => {
        state.local.unshift(action.payload);
      },
      prepare: (input: Pick<Notification, 'kind' | 'title' | 'body'>) => ({
        payload: { ...input, id: `local-${nanoid()}`, createdAt: new Date().toISOString(), read: false },
      }),
    },
    localNotificationsRead: (state) => {
      for (const notification of state.local) notification.read = true;
    },
  },
  selectors: {
    selectLocalNotifications: (state) => state.local,
  },
});

export const { notificationAdded, localNotificationsRead } = notificationsSlice.actions;
export const { selectLocalNotifications } = notificationsSlice.selectors;
