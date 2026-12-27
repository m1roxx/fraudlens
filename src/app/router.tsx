import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';

import { can, selectIsAuthenticated, useGetMeQuery, type Permission } from '@/entities/session';
import { getErrorMessage } from '@/shared/api';
import { routes } from '@/shared/config';
import { ErrorState, LoadingState } from '@/shared/ui/query-state';

import { AppLayout } from './layouts/AppLayout';

// Every page is a separate chunk: its code, and the API endpoints it injects,
// are downloaded only when the page is first opened.
const pages = {
  login: () => import('@/pages/login'),
  dashboard: () => import('@/pages/dashboard'),
  calls: () => import('@/pages/calls'),
  assignments: () => import('@/pages/assignments'),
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
const CallDetailPage = lazy(() => import('@/pages/call-detail'));
const AssignmentsPage = lazy(pages.assignments);
const AssignmentQueue = lazy(() => pages.assignments().then((page) => ({ default: page.AssignmentQueue })));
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
 * Opens the nested routes only to the roles with the permission. The navigation hides
 * the links as well, but the address can be typed by hand. A closed page is not even
 * mounted, so it sends no requests. The server has the last word: it answers 403
 * whatever the client shows.
 */
function RequirePermission({ needs }: { needs: Permission }) {
  const { t } = useTranslation();
  const { data: user, error, refetch } = useGetMeQuery();
  if (user) return can(user.role, needs) ? <Outlet /> : <ForbiddenPage />;
  if (!error) return <LoadingState label={t('common.loading')} />;
  return (
    <ErrorState
      title={t('common.errorTitle')}
      message={getErrorMessage(error, t('common.networkError'))}
      retryLabel={t('common.retry')}
      onRetry={refetch}
    />
  );
}

/** The routes of the app; the diagram and the table of permissions are in docs/ROUTING_AND_ACCESS.md. */
export function AppRouter() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path={routes.login} element={<LoginPage />} />
        <Route element={<ProtectedLayout />}>
          <Route index element={<Navigate to={routes.dashboard} replace />} />
          <Route path={routes.dashboard} element={<DashboardPage />} />
          <Route path={routes.notifications} element={<NotificationsPage />} />
          <Route path={routes.settings} element={<SettingsPage />} />
          <Route element={<RequirePermission needs="calls.read" />}>
            <Route path={routes.calls} element={<CallsPage />}>
              <Route path=":callId" element={<CallDetailPage />} />
            </Route>
          </Route>
          <Route element={<RequirePermission needs="calls.assign" />}>
            <Route path={routes.assignments} element={<AssignmentsPage />}>
              <Route index element={<AssignmentQueue />} />
              <Route path=":analystId" element={<AssignmentQueue />} />
            </Route>
          </Route>
          <Route element={<RequirePermission needs="recordings.analyse" />}>
            <Route path={routes.analyses} element={<AnalysesPage />} />
          </Route>
          <Route element={<RequirePermission needs="corpus.read" />}>
            <Route path={routes.corpus} element={<CorpusPage />} />
          </Route>
          <Route element={<RequirePermission needs="experiments.read" />}>
            <Route path={routes.experiments} element={<ExperimentsPage />} />
          </Route>
          <Route element={<RequirePermission needs="users.manage" />}>
            <Route path={routes.users} element={<UsersPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
