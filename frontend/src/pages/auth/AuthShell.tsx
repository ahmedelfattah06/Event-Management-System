import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { TicketShape } from '../../components/ui/TicketShape';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="page py-10 lg:py-16">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_0.9fr]">
        <div className={wide ? 'mx-auto w-full max-w-xl' : 'mx-auto w-full max-w-md'}>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm muted sm:text-base">{subtitle}</p>
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-sm muted">{footer}</div>}
        </div>

        <div className="relative hidden lg:block" aria-hidden>
          <div className="relative mx-auto w-full max-w-[420px]">
            <div className="absolute -inset-6 rounded-[32px] bg-surface" />
            <div className="relative rotate-[-2deg]">
              <TicketShape perforation="calc(100% - 96px)" className="shadow-lift">
                <div className="relative h-52 overflow-hidden rounded-t-[13px]">
                  <div className="cover-fallback h-full w-full" />
                  <div className="absolute inset-x-0 bottom-0 bg-[#15173B]/85 px-6 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-marigold">
                      EMS · The box office
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#F7F4EC]">
                      {t('footer.tagline')}
                    </p>
                  </div>
                </div>
                <div className="flex items-end justify-between gap-4 px-6 pb-5 pt-6">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] muted">
                      ADMIT ONE
                    </p>
                    <p className="nums mt-1 text-2xl font-bold">№ 004 218</p>
                  </div>
                  <div className="text-end">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] muted">
                      DOORS
                    </p>
                    <p className="nums mt-1 text-lg font-bold">20:00</p>
                  </div>
                </div>
              </TicketShape>
            </div>
            <div className="absolute -bottom-6 -start-8 rotate-[6deg] rounded-ticket border border-mist bg-stub px-4 py-3 shadow-lift">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] muted">
                {t('home.step3Title')}
              </p>
              <p className="mt-1 text-sm font-semibold">{t('home.step3Text').slice(0, 44)}…</p>
            </div>
          </div>
          <p className="mt-12 text-center text-xs muted">
            {t('footer.demoNote')}{' '}
            <Link to="/events" className="link">
              {t('nav.browse')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
