import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  ScanLine,
  Shield,
  Ticket,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { LanguageToggle, ThemeToggle } from '../ui/Toggles';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';

function AccountMenu() {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className="hidden text-sm font-semibold text-ink hover:text-ultra sm:block">
          {t('common.signIn')}
        </Link>
        <Link to="/register">
          <Button size="sm">{t('auth.createAccount')}</Button>
        </Link>
      </div>
    );
  }

  const initial = user.name.trim().charAt(0).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('nav.account')}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full ps-1 pe-2 hover:bg-surface"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper">
          {initial}
        </span>
        <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute end-0 top-12 z-50 w-64 overflow-hidden rounded-ticket border border-mist bg-stub shadow-overlay"
        >
          <div className="border-b border-mist px-4 py-3">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs muted">{user.email}</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-ultra">
              {user.role === 'ADMIN'
                ? t('nav.admin')
                : user.role === 'ORGANIZER'
                  ? t('nav.organizer')
                  : user.role === 'STAFF'
                    ? t('nav.scanner')
                    : t('auth.attendee')}
            </p>
          </div>
          <div className="py-1.5">
            <MenuLink to="/tickets" icon={<Ticket className="h-4 w-4" />} label={t('common.myTickets')} onSelect={() => setOpen(false)} />
            <MenuLink to="/notifications" icon={<Bell className="h-4 w-4" />} label={t('common.notifications')} onSelect={() => setOpen(false)} />
            <MenuLink to="/profile" icon={<UserRound className="h-4 w-4" />} label={t('common.profile')} onSelect={() => setOpen(false)} />
            {(user.role === 'ORGANIZER' || user.role === 'ADMIN') && (
              <MenuLink
                to="/organizer"
                icon={<LayoutDashboard className="h-4 w-4" />}
                label={t('nav.organizer')}
                onSelect={() => setOpen(false)}
              />
            )}
            {(user.role === 'STAFF' || user.role === 'ORGANIZER' || user.role === 'ADMIN') && (
              <MenuLink
                to="/scanner"
                icon={<ScanLine className="h-4 w-4" />}
                label={t('nav.scanner')}
                onSelect={() => setOpen(false)}
              />
            )}
            {user.role === 'ADMIN' && (
              <MenuLink to="/admin" icon={<Shield className="h-4 w-4" />} label={t('nav.admin')} onSelect={() => setOpen(false)} />
            )}
          </div>
          <div className="border-t border-mist px-2 py-2">
            <div className="flex items-center justify-between gap-1 px-1 py-1">
              <LanguageToggle />
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium hover:bg-surface"
              >
                {theme === 'dark' ? t('common.light') : t('common.dark')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                setOpen(false);
                navigate('/');
              }}
              className="flex w-full items-center gap-2 rounded-control px-3 py-2.5 text-sm font-medium text-invalid hover:bg-surface"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              {t('common.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  to,
  icon,
  label,
  onSelect,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  onSelect: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onSelect}
      role="menuitem"
      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium hover:bg-surface"
    >
      <span className="text-muted">{icon}</span>
      {label}
    </Link>
  );
}

export function TopBar() {
  const { t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-mist bg-paper">
      <div className="page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-7">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            <Link to="/events" className="rounded-control px-3 py-2 text-sm font-medium hover:bg-surface">
              {t('nav.browse')}
            </Link>
            <Link to="/#how" className="rounded-control px-3 py-2 text-sm font-medium hover:bg-surface">
              {t('nav.howItWorks')}
            </Link>
            <Link to="/register?role=ORGANIZER" className="rounded-control px-3 py-2 text-sm font-medium hover:bg-surface">
              {t('nav.forOrganizers')}
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <div className="hidden items-center gap-1 sm:flex">
            <LanguageToggle compact />
            <ThemeToggle />
          </div>
          <AccountMenu />
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface md:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Menu"
          >
            <span className="flex flex-col gap-1.5" aria-hidden>
              <span className="block h-0.5 w-5 bg-ink" />
              <span className="block h-0.5 w-5 bg-ink" />
            </span>
          </button>
        </div>
      </div>
      {mobileOpen && (
        <div className="border-t border-mist bg-stub px-4 py-3 md:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            <Link to="/events" onClick={() => setMobileOpen(false)} className="rounded-control px-2 py-3 text-sm font-medium hover:bg-surface">
              {t('nav.browse')}
            </Link>
            <Link to="/#how" onClick={() => setMobileOpen(false)} className="rounded-control px-2 py-3 text-sm font-medium hover:bg-surface">
              {t('nav.howItWorks')}
            </Link>
            <Link to="/register?role=ORGANIZER" onClick={() => setMobileOpen(false)} className="rounded-control px-2 py-3 text-sm font-medium hover:bg-surface">
              {t('nav.forOrganizers')}
            </Link>
            <div className="mt-2 flex items-center gap-2 border-t border-mist pt-3 sm:hidden">
              <LanguageToggle />
              <ThemeToggle />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
