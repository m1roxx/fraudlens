import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import { useGetNotificationsQuery } from '../api/notificationApi';
import { selectLocalNotifications } from './notificationsSlice';

/** Server and in-app notifications as one list, newest first. */
export function useNotifications() {
  const query = useGetNotificationsQuery();
  const local = useSelector(selectLocalNotifications);

  const notifications = useMemo(
    () => [...local, ...(query.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [local, query.data],
  );
  const unreadCount = useMemo(() => notifications.filter((item) => !item.read).length, [notifications]);

  return { notifications, unreadCount, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch };
}
