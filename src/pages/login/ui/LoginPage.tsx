import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router';

import { LoginForm } from '@/features/login';
import { LanguageSelect } from '@/features/switch-language';
import { selectIsAuthenticated } from '@/entities/session';
import { env, routes } from '@/shared/config';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Logo } from '@/shared/ui/logo';

/** The account that exists in the mock API. */
const DEMO_ACCOUNT = { email: 'researcher@fraudlens.dev', password: 'demo1234' };

export function LoginPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  if (isAuthenticated) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? routes.dashboard} replace />;
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <div className="flex items-center gap-2 font-heading text-xl font-semibold">
        <Logo className="size-7" />
        FraudLens
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{t('auth.title')}</CardTitle>
          <CardDescription>{t('auth.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <LoginForm defaultValues={env.useMockApi ? DEMO_ACCOUNT : undefined} />
          {env.useMockApi && <p className="text-xs text-muted-foreground">{t('auth.demoHint')}</p>}
        </CardContent>
      </Card>
      <LanguageSelect />
    </main>
  );
}
