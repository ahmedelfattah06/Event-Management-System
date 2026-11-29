import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Home, Ticket } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { Button } from '../components/ui/Button';
import { TicketShape } from '../components/ui/TicketShape';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="page flex h-16 items-center">
        <Logo />
      </header>

      <main className="page flex flex-1 flex-col items-center justify-center py-10">
        <div className="w-full max-w-md">
          <TicketShape perforation="calc(100% - 150px)" notchBg="var(--paper)" className="shadow-lift">
            <div className="flex flex-col items-center px-6 pb-8 pt-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface">
                <Ticket className="h-6 w-6 text-ultra" aria-hidden />
              </span>
              <p className="nums mt-5 text-6xl font-extrabold leading-none text-ultra">404</p>
              <h1 className="mt-4 text-2xl font-extrabold">{t('errors.notFound')}</h1>
              <p className="mt-2 max-w-xs text-sm muted">{t('errors.notFoundHint')}</p>
            </div>
            <div
              className="flex flex-col items-center justify-center gap-2 border-t border-dashed border-mist px-6 pb-6 pt-5"
              style={{ minHeight: 150 }}
            >
              <Link to="/" className="w-full">
                <Button fullWidth>
                  <Home className="h-4 w-4" aria-hidden />
                  {t('errors.goHome')}
                </Button>
              </Link>
              <Link to="/events" className="link inline-flex items-center gap-1.5 text-sm font-semibold">
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
                {t('nav.browse')}
              </Link>
            </div>
          </TicketShape>
        </div>
      </main>

      <footer className="page py-6 text-center text-xs muted">{t('footer.demoNote')}</footer>
    </div>
  );
}
