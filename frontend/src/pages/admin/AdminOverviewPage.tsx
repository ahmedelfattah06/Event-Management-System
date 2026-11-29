import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  BadgeCheck,
  CalendarDays,
  CalendarPlus,
  CircleDollarSign,
  ShieldCheck,
  Ticket as TicketIcon,
  Users,
  Wallet,
} from 'lucide-react';
import { adminApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { AdminStats } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

const statusLabel: Record<string, string> = {
  DRAFT: 'org.statusDraft',
  PENDING_APPROVAL: 'org.statusPending',
  PUBLISHED: 'org.statusPublished',
  CANCELLED: 'org.statusCancelled',
  COMPLETED: 'org.statusCompleted',
};

const statusColor: Record<string, string> = {
  DRAFT: 'var(--muted)',
  PENDING_APPROVAL: 'var(--marigold)',
  PUBLISHED: 'var(--granted)',
  CANCELLED: 'var(--invalid)',
  COMPLETED: 'var(--ultra)',
};

function Stat({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
  tone?: 'marigold' | 'invalid' | 'granted';
}) {
  const toneClass =
    tone === 'marigold' ? 'text-used' : tone === 'invalid' ? 'text-invalid' : 'text-ultra';
  return (
    <div className="rounded-ticket border border-mist bg-stub p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide muted">{label}</p>
        <span className={toneClass}>{icon}</span>
      </div>
      <p className="nums mt-2 text-2xl font-extrabold">{value}</p>
      {hint && <p className="mt-0.5 text-xs muted">{hint}</p>}
    </div>
  );
}

export function AdminOverviewPage() {
  const { t } = useTranslation();
  const { money, number } = useFormatters();

  const { data, isLoading, isError, refetch } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: adminApi.stats,
  });

  const waiting = (data?.pendingOrganizers ?? 0) + (data?.pendingEvents ?? 0);

  return (
    <div>
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.subtitle')}
        actions={
          <Link to="/admin/approvals">
            <Button variant={waiting > 0 ? 'primary' : 'secondary'}>
              <BadgeCheck className="h-4 w-4" aria-hidden />
              {t('admin.openApprovals')}
              {waiting > 0 && (
                <span className="nums ms-1 rounded-full bg-white/25 px-1.5 text-xs">{waiting}</span>
              )}
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-ticket" />
          ))}
        </div>
      ) : isError || !data ? (
        <ErrorState message={t('errors.generic')} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label={t('admin.totalUsers')}
              value={number(data.users.total)}
              hint={t('admin.registered')}
              icon={<Users className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('admin.totalEvents')}
              value={number(data.events.total)}
              hint={t('admin.moderateEvents')}
              icon={<CalendarDays className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('admin.revenue')}
              value={money(data.revenue)}
              hint={t('admin.confirmedBookings')}
              icon={<Wallet className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('admin.ticketsSold')}
              value={number(data.ticketsSold)}
              hint={`${number(data.confirmedBookings)} ${t('admin.confirmedBookings').toLowerCase()}`}
              icon={<TicketIcon className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('admin.pendingOrganizers')}
              value={number(data.pendingOrganizers)}
              hint={t('admin.organizersQueue')}
              icon={<BadgeCheck className="h-4 w-4" aria-hidden />}
              tone="marigold"
            />
            <Stat
              label={t('admin.pendingEvents')}
              value={number(data.pendingEvents)}
              hint={t('admin.eventsQueue')}
              icon={<CalendarPlus className="h-4 w-4" aria-hidden />}
              tone="marigold"
            />
            <Stat
              label={t('admin.confirmedBookings')}
              value={number(data.confirmedBookings)}
              hint={t('booking.confirmed')}
              icon={<CircleDollarSign className="h-4 w-4" aria-hidden />}
              tone="granted"
            />
            <div className="rounded-ticket border border-mist bg-stub p-4">
              <p className="text-xs font-semibold uppercase tracking-wide muted">
                {t('admin.quickActions')}
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                <Link to="/admin/approvals" className="link text-sm font-semibold">
                  {t('admin.openApprovals')}
                </Link>
                <Link to="/admin/users" className="link text-sm font-semibold">
                  {t('admin.manageUsers')}
                </Link>
                <Link to="/admin/events" className="link text-sm font-semibold">
                  {t('admin.moderateEvents')}
                </Link>
              </div>
            </div>
          </div>

          {waiting > 0 && (
            <Link
              to="/admin/approvals"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-ticket border border-marigold/60 bg-stub px-4 py-3 hover:border-marigold"
            >
              <p className="flex items-center gap-2 text-sm font-medium">
                <Chip tone="marigold">{waiting}</Chip>
                {t('admin.waitingCount', { count: waiting })}
              </p>
              <span className="link text-sm font-semibold">{t('admin.openApprovals')}</span>
            </Link>
          )}

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
              <h2 className="text-base font-bold">{t('admin.roleBreakdown')}</h2>
              <ul className="mt-4 space-y-3">
                {(['ATTENDEE', 'ORGANIZER', 'STAFF', 'ADMIN'] as const).map((role) => {
                  const count = data.users.byRole[role] ?? 0;
                  const percent = data.users.total ? Math.round((count / data.users.total) * 100) : 0;
                  return (
                    <li key={role}>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{t(`roles.${role.toLowerCase()}`)}</span>
                        <span className="nums muted">
                          {number(count)} · {percent}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist">
                        <div className="h-full rounded-full bg-ultra" style={{ width: `${percent}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
              <h2 className="text-base font-bold">{t('admin.statusBreakdown')}</h2>
              <ul className="mt-4 space-y-3">
                {Object.keys(statusLabel).map((status) => {
                  const count = data.events.byStatus[status] ?? 0;
                  const percent = data.events.total
                    ? Math.round((count / data.events.total) * 100)
                    : 0;
                  return (
                    <li key={status}>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{t(statusLabel[status])}</span>
                        <span className="nums muted">
                          {number(count)} · {percent}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${percent}%`, background: statusColor[status] }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-5 flex items-center gap-2 rounded-control bg-surface px-3 py-2 text-xs muted">
                <ShieldCheck className="h-4 w-4 shrink-0 text-ultra" aria-hidden />
                {t('admin.eventsHint')}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
