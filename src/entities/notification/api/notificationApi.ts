import { baseApi, type Notification } from '@/shared/api';

export const notificationApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getNotifications: build.query<Notification[], void>({
      query: () => '/notifications',
      providesTags: ['Notification'],
    }),
    readAllNotifications: build.mutation<void, void>({
      query: () => ({ url: '/notifications/read-all', method: 'POST' }),
      // Optimistic update: mark everything as read at once, undo if the request fails.
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        const patch = dispatch(
          notificationApi.util.updateQueryData('getNotifications', undefined, (draft) => {
            for (const notification of draft) notification.read = true;
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),
  }),
});

export const { useGetNotificationsQuery, useReadAllNotificationsMutation } = notificationApi;
