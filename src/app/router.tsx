import { lazy, Suspense, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { selectIsAuthenticated, useGetMeQuery } from '@/entities/session';
import type { Role } from '@/shared/api';
import { routes } from '@/shared/config';

import { AppLayout } from './layouts/AppLayout';

// Every page is a separate chunk: its code, and the API endpoints it injects,
// are downloaded only when the page is first opened.
const pages = {
  login: () => import('@/pages/login'),
  dashboard: () => import('@/pages/dashboard'),
  calls: () => import('@/pages/calls'),
  analyses: () => import('@/pages/analyses'),
  corpus: () => import('@/pages/corpus'),
  experiments: () => import('@/pages/experiments'),
  notifications: () => import('@/pages/notifications'),
  settings: () => import('@/pages/settings'),
  users: () => import('@/pages/users'),
};
const LoginPage = lazy(pages.login);
const DashboardPage = lazy(pages.dashboard);
const CallsPage = lazy(pages.calls);
const AnalysesPage = lazy(pages.analyses);
const CorpusPage = lazy(pages.corpus);
const ExperimentsPage = lazy(pages.experiments);
const NotificationsPage = lazy(pages.notifications);
const SettingsPage = lazy(pages.settings);
const UsersPage = lazy(pages.users);
const ForbiddenPage = lazy(() => import('@/pages/forbidden'));
const NotFoundPage = lazy(() => import('@/pages/not-found'));

/**
 * Starts downloading the page of the address the app was opened with. Called at start-up,
 * so the chunk loads while the app is still starting instead of after its first render.
 * The second import of the same module by `lazy` then resolves at once.
 */
export function preloadPage(pathname: string) {
  const name = pathname.split('/')[1] ?? '';
  if (name in pages) void pages[name as keyof typeof pages]();
}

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
    <Suspense fallback={null}>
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
    </Suspense>
  );
}
