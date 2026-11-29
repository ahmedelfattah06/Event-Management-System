import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import ar from '../locales/ar.json';

const saved = typeof window !== 'undefined' ? window.localStorage.getItem('ems_lang') : null;
const initial = saved === 'ar' ? 'ar' : 'en';

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

function applyDocumentLanguage(lang: string) {
  if (typeof document === 'undefined') return;
  const rtl = lang === 'ar';
  document.documentElement.lang = lang;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  try {
    window.localStorage.setItem('ems_lang', lang);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

applyDocumentLanguage(initial);
i18n.on('languageChanged', applyDocumentLanguage);

export default i18n;
