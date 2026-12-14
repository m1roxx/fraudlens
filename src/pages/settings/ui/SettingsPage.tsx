import { useTranslation } from 'react-i18next';

import { EditProfileForm } from '@/features/edit-profile';
import { ApiSimulator } from '@/features/simulate-api';
import { LanguageSelect } from '@/features/switch-language';
import { ThemeSelect } from '@/features/switch-theme';
import { useGetMeQuery } from '@/entities/session';
import { env } from '@/shared/config';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Label } from '@/shared/ui/label';
import { PageHeader } from '@/shared/ui/page-header';
import { LoadingState } from '@/shared/ui/query-state';

export function SettingsPage() {
  const { t } = useTranslation();
  const { data: user } = useGetMeQuery();

  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.title')}</CardTitle>
            <CardDescription>{t('profile.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            {user ? <EditProfileForm key={user.id} user={user} /> : <LoadingState label={t('common.loading')} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.appearanceTitle')}</CardTitle>
            <CardDescription>{t('settings.appearanceDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="theme">{t('settings.theme.label')}</Label>
              <ThemeSelect id="theme" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="language">{t('settings.language')}</Label>
              <LanguageSelect id="language" />
            </div>
          </CardContent>
        </Card>
        {env.useMockApi && (
          <Card>
            <CardHeader>
              <CardTitle>{t('settings.api.title')}</CardTitle>
              <CardDescription>{t('settings.api.description')}</CardDescription>
            </CardHeader>
            <CardContent>
              <ApiSimulator />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
