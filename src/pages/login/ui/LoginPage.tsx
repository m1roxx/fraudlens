import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router';

import { LoginForm } from '@/features/login';
import { LanguageSelect } from '@/features/switch-language';
import { selectIsAuthenticated } from '@/entities/session';
import { env, routes } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Logo } from '@/shared/ui/logo';

/** The accounts that exist in the mock API, one for each role. */
const DEMO_ACCOUNTS = {
  analyst: { email: 'researcher@fraudlens.dev', password: 'demo1234' },
  manager: { email: 'manager@fraudlens.dev', password: 'demo1234' },
  admin: { email: 'admin@fraudlens.dev', password: 'demo1234' },
} as const;
type DemoRole = keyof typeof DEMO_ACCOUNTS;

export function LoginPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const [demoRole, setDemoRole] = useState<DemoRole>('analyst');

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
          {env.useMockApi && (
            <div className="grid gap-2">
              <p className="text-xs text-muted-foreground">{t('auth.demoHint')}</p>
              <div className="flex flex-wrap gap-2">
                {(['analyst', 'manager', 'admin'] as const).map((role) => (
                  <Button
                    key={role}
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn('flex-1', demoRole === role && 'border-foreground bg-muted')}
                    aria-pressed={demoRole === role}
                    onClick={() => setDemoRole(role)}
                  >
                    {t(`role.${role}`)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {/* The key remounts the form, so it starts with the chosen account. */}
          <LoginForm key={demoRole} defaultValues={env.useMockApi ? DEMO_ACCOUNTS[demoRole] : undefined} />
        </CardContent>
      </Card>
      <LanguageSelect />
    </main>
  );
}
