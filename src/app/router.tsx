import type { ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import LoginPage from '@/pages/login';
import DashboardPage from '@/pages/dashboard';
import CallsPage from '@/pages/calls';
import AnalysesPage from '@/pages/analyses';
import CorpusPage from '@/pages/corpus';
import ExperimentsPage from '@/pages/experiments';
import NotificationsPage from '@/pages/notifications';
import SettingsPage from '@/pages/settings';
import UsersPage from '@/pages/users';
import ForbiddenPage from '@/pages/forbidden';
import NotFoundPage from '@/pages/not-found';
import { selectIsAuthenticated, useGetMeQuery } from '@/entities/session';
import type { Role } from '@/shared/api';
import { routes } from '@/shared/config';

import { AppLayout } from './layouts/AppLayout';

/** Lets signed-in users through and sends everyone else to the login page. */
function ProtectedLayout() {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={routes.login} replace state={{ from: location.pathname + location.search }} />;
  }
  return <AppLayout />;
}

/**
 * Opens a page only to one role. The navigation hides the link as well, but
 * the address can be typed by hand, so the route is guarded too. The server
 * has the last word: it answers 403 whatever the client shows.
 */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { data: user, isLoading } = useGetMeQuery();
  if (isLoading || !user) return null;
  return user.role === role ? children : <ForbiddenPage />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path={routes.login} element={<LoginPage />} />
      <Route element={<ProtectedLayout />}>
        <Route index element={<Navigate to={routes.dashboard} replace />} />
        <Route path={routes.dashboard} element={<DashboardPage />} />
        <Route path={routes.calls} element={<CallsPage />} />
        <Route path={`${routes.calls}/:callId`} element={<CallsPage />} />
        <Route path={routes.analyses} element={<AnalysesPage />} />
        <Route path={routes.corpus} element={<CorpusPage />} />
        <Route path={routes.experiments} element={<ExperimentsPage />} />
        <Route path={routes.notifications} element={<NotificationsPage />} />
        <Route
          path={routes.users}
          element={
            <RequireRole role="admin">
              <UsersPage />
            </RequireRole>
          }
        />
        <Route path={routes.settings} element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
