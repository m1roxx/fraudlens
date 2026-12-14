import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { routes } from '@/shared/config';
import { Button } from '@/shared/ui/button';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="font-heading text-2xl font-semibold">{t('notFound.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('notFound.body')}</p>
      <Button asChild>
        <Link to={routes.dashboard}>{t('notFound.back')}</Link>
      </Button>
    </main>
  );
}
