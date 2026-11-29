import { useTranslation } from 'react-i18next';
import { Languages, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const next = i18n.language === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      onClick={() => void i18n.changeLanguage(next)}
      aria-label={t('common.language')}
      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-ink hover:bg-surface"
    >
      <Languages className="h-4 w-4" aria-hidden />
      {!compact && <span>{next === 'ar' ? 'العربية' : 'English'}</span>}
      {compact && <span>{next === 'ar' ? 'AR' : 'EN'}</span>}
    </button>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={t('common.theme')}
      title={theme === 'dark' ? t('common.light') : t('common.dark')}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-surface"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
