import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Home, ScanLine, Ticket, UserRound } from 'lucide-react';
import clsx from 'clsx';
import type { Role } from '../../lib/types';

const itemClass = (active: boolean) =>
  clsx(
    'flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-semibold',
    active ? 'text-ultra' : 'text-muted',
  );

export function BottomNav({ role }: { role?: Role }) {
  const { t } = useTranslation();

  const items =
    role === 'STAFF'
      ? [
          { to: '/scanner', label: t('nav.scanner'), icon: ScanLine },
          { to: '/profile', label: t('common.profile'), icon: UserRound },
        ]
      : [
          { to: '/', label: t('common.home'), icon: Home, end: true },
          { to: '/events', label: t('common.events'), icon: CalendarDays },
          { to: '/tickets', label: t('common.myTickets'), icon: Ticket },
          { to: '/profile', label: t('common.profile'), icon: UserRound },
        ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-mist bg-stub md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Primary"
    >
      <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => itemClass(isActive)}>
            {({ isActive }) => (
              <>
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} aria-hidden />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
