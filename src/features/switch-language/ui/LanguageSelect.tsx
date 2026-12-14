import { useTranslation } from 'react-i18next';

import { LANGUAGES, type AppLanguage } from '@/shared/i18n';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

const NAMES: Record<AppLanguage, string> = { en: 'English', ru: 'Русский' };

export function LanguageSelect({ id }: { id?: string }) {
  const { i18n } = useTranslation();
  const current = LANGUAGES.find((language) => i18n.language.startsWith(language)) ?? 'en';
  return (
    <Select value={current} onValueChange={(value) => void i18n.changeLanguage(value)}>
      <SelectTrigger id={id} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LANGUAGES.map((language) => (
          <SelectItem key={language} value={language}>
            {NAMES[language]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
