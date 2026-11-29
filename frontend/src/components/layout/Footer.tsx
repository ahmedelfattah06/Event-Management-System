import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Logo } from '../ui/Logo';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="mt-20 border-t border-mist bg-stub">
      <div className="page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm muted">{t('footer.tagline')}</p>
          <p className="mt-4 text-xs muted">{t('footer.demoNote')}</p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">{t('footer.explore')}</h2>
          <ul className="mt-3 space-y-2 text-sm muted">
            <li>
              <Link to="/events" className="hover:text-ultra">
                {t('nav.browse')}
              </Link>
            </li>
            <li>
              <Link to="/#how" className="hover:text-ultra">
                {t('nav.howItWorks')}
              </Link>
            </li>
            <li>
              <Link to="/tickets" className="hover:text-ultra">
                {t('common.myTickets')}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold">{t('footer.organizers')}</h2>
          <ul className="mt-3 space-y-2 text-sm muted">
            <li>
              <Link to="/register?role=ORGANIZER" className="hover:text-ultra">
                {t('home.organizerCta')}
              </Link>
            </li>
            <li>
              <Link to="/login" className="hover:text-ultra">
                {t('nav.organizer')}
              </Link>
            </li>
            <li>
              <a href="mailto:hello@ems.local" className="hover:text-ultra">
                {t('footer.contact')}
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-mist">
        <div className="page flex flex-col gap-1 py-5 text-xs muted sm:flex-row sm:items-center sm:justify-between">
          <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
          <p>{t('footer.demoNote')}</p>
        </div>
      </div>
    </footer>
  );
}
