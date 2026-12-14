import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import ru from './locales/ru.json';

export const LANGUAGES = ['en', 'ru'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'fraudlens.language';

function detectLanguage(): AppLanguage {
  const stored = localStorage.getItem(STORAGE_KEY);
  const candidate = stored ?? navigator.language.slice(0, 2);
  return LANGUAGES.find((language) => language === candidate) ?? 'en';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ru: { translation: ru } },
  lng: detectLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

document.documentElement.lang = i18n.language;
i18n.on('languageChanged', (language) => {
  localStorage.setItem(STORAGE_KEY, language);
  document.documentElement.lang = language;
});

export { i18n };
