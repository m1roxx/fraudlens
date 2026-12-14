import { useCallback } from 'react';

import { localNotificationsRead, useReadAllNotificationsMutation } from '@/entities/notification';
import { useAppDispatch } from '@/shared/lib/redux';

/** Marks both the server and the in-app notifications as read. */
export function useMarkAllRead() {
  const dispatch = useAppDispatch();
  const [readAll] = useReadAllNotificationsMutation();

  return useCallback(() => {
    dispatch(localNotificationsRead());
    void readAll();
  }, [dispatch, readAll]);
}
