import { useCallback } from 'react';

import { logout } from '@/entities/session';
import { useAppDispatch } from '@/shared/lib/redux';

export function useLogout() {
  const dispatch = useAppDispatch();
  return useCallback(() => dispatch(logout()), [dispatch]);
}
