import { useTranslation } from 'react-i18next';

import { useTheme, type Theme } from '@/shared/lib/theme';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

const THEMES: Theme[] = ['system', 'light', 'dark'];

export function ThemeSelect({ id }: { id?: string }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  return (
    <Select value={theme} onValueChange={(value) => setTheme(value as Theme)}>
      <SelectTrigger id={id} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {THEMES.map((option) => (
          <SelectItem key={option} value={option}>
            {t(`settings.theme.${option}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
