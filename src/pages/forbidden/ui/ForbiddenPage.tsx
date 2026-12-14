import { LockKeyIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { routes } from '@/shared/config';
import { Button } from '@/shared/ui/button';

/** Shown inside the app shell when the role of the user does not open the page. */
export function ForbiddenPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <LockKeyIcon className="size-8 text-muted-foreground" weight="duotone" />
      <h1 className="font-heading text-2xl font-semibold">{t('forbidden.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('forbidden.body')}</p>
      <Button asChild>
        <Link to={routes.dashboard}>{t('forbidden.back')}</Link>
      </Button>
    </div>
  );
}
