import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  LayoutDashboard,
  ScanLine,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../context/AuthContext';
import { Logo } from '../ui/Logo';
import { LanguageToggle, ThemeToggle } from '../ui/Toggles';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

export function SidebarLayout({ role }: { role: 'ORGANIZER' | 'ADMIN' }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const items: NavItem[] =
    role === 'ADMIN'
      ? [
          { to: '/admin', label: t('nav.overview'), icon: LayoutDashboard, end: true },
          { to: '/admin/users', label: t('nav.users'), icon: Users },
          { to: '/admin/approvals', label: t('nav.approvals'), icon: BadgeCheck },
          { to: '/admin/events', label: t('nav.moderation'), icon: CalendarDays },
          { to: '/scanner', label: t('nav.scanner'), icon: ScanLine },
        ]
      : [
          { to: '/organizer', label: t('nav.overview'), icon: LayoutDashboard, end: true },
          { to: '/organizer/events', label: t('nav.myEvents'), icon: CalendarDays },
          { to: '/scanner', label: t('nav.scanner'), icon: ScanLine },
        ];

  const nav = (
    <nav className="mt-8 flex flex-col gap-1" aria-label={role === 'ADMIN' ? t('nav.admin') : t('nav.organizer')}>
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            clsx(
              'flex min-h-[44px] items-center gap-2.5 rounded-control px-3 text-sm font-medium',
              isActive ? 'bg-surface text-ultra' : 'text-ink hover:bg-surface',
            )
          }
        >
          <Icon className="h-4 w-4" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  const asideContent = (
    <>
      <Logo to={role === 'ADMIN' ? '/admin' : '/organizer'} />
      <p className="mt-5 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {role === 'ADMIN' ? t('nav.admin') : t('nav.organizer')}
      </p>
      {nav}
      <div className="mt-auto border-t border-mist pt-4">
        <div className="flex items-center gap-2 px-2 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper">
            {user?.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="truncate text-xs muted">{user?.email}</p>
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <LanguageToggle compact />
          <ThemeToggle />
        </div>
        <Link
          to="/"
          className="mt-2 flex min-h-[40px] items-center gap-2 rounded-control px-3 text-sm font-medium muted hover:bg-surface"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
          {t('nav.backToSite')}
        </Link>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-e border-mist bg-stub px-4 py-5 lg:flex">
        {asideContent}
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-mist bg-paper px-4 lg:hidden">
          <Logo to={role === 'ADMIN' ? '/admin' : '/organizer'} />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface"
          >
            <span className="flex flex-col gap-1.5" aria-hidden>
              <span className="block h-0.5 w-5 bg-ink" />
              <span className="block h-0.5 w-5 bg-ink" />
            </span>
          </button>
        </header>

        <main className="page py-6 lg:py-9">
          <Outlet />
        </main>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0"
            style={{ background: 'rgba(10,11,34,0.58)' }}
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 start-0 flex w-[280px] flex-col border-e border-mist bg-stub px-4 py-5">
            <div className="flex items-center justify-between">
              <Logo to={role === 'ADMIN' ? '/admin' : '/organizer'} />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {asideContent}
          </div>
        </div>
      )}
    </div>
  );
}
