import { lazy, Suspense } from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { selectIsAuthenticated } from '@/entities/session';
import { routes } from '@/shared/config';

import { AppLayout } from './layouts/AppLayout';

// Every page is a separate chunk: its code, and the API endpoints it injects,
// are downloaded only when the page is first opened.
const LoginPage = lazy(() => import('@/pages/login'));
const DashboardPage = lazy(() => import('@/pages/dashboard'));
const CallsPage = lazy(() => import('@/pages/calls'));
const ExperimentsPage = lazy(() => import('@/pages/experiments'));
const NotificationsPage = lazy(() => import('@/pages/notifications'));
const SettingsPage = lazy(() => import('@/pages/settings'));
const NotFoundPage = lazy(() => import('@/pages/not-found'));

/** Lets signed-in users through and sends everyone else to the login page. */
function ProtectedLayout() {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={routes.login} replace state={{ from: location.pathname + location.search }} />;
  }
  return <AppLayout />;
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
          <Route path={routes.experiments} element={<ExperimentsPage />} />
          <Route path={routes.notifications} element={<NotificationsPage />} />
          <Route path={routes.settings} element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
