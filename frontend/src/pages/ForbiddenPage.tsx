import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Home, LockKeyhole } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TicketShape } from '../components/ui/TicketShape';

export function ForbiddenPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="page flex min-h-[70vh] flex-col items-center justify-center py-12">
      <div className="w-full max-w-md">
        <TicketShape perforation="calc(100% - 150px)" notchBg="var(--paper)" className="shadow-lift">
          <div className="flex flex-col items-center px-6 pb-8 pt-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface">
              <LockKeyhole className="h-6 w-6 text-invalid" aria-hidden />
            </span>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.24em] text-invalid">403</p>
            <h1 className="mt-2 text-2xl font-extrabold">{t('errors.forbidden')}</h1>
            <p className="mt-2 max-w-xs text-sm muted">{t('errors.notFoundHint')}</p>
          </div>
          <div
            className="flex flex-col items-center justify-center gap-2 border-t border-dashed border-mist px-6 pb-6 pt-5"
            style={{ minHeight: 150 }}
          >
            <Button variant="secondary" fullWidth onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {t('common.back')}
            </Button>
            <Link to="/" className="link inline-flex items-center gap-1.5 text-sm font-semibold">
              <Home className="h-4 w-4" aria-hidden />
              {t('errors.goHome')}
            </Link>
          </div>
        </TicketShape>
      </div>
    </div>
  );
}
