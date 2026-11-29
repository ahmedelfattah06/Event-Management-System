import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CircleDollarSign,
  Gauge,
  ScanLine,
  Ticket as TicketIcon,
} from 'lucide-react';
import { eventsApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

interface Overview {
  events: number;
  published: number;
  drafts: number;
  pendingApproval: number;
  ticketsSold: number;
  revenue: number;
  payments: number;
  bookings: number;
  checkedIn: number;
  capacity: number;
  occupancyPercent: number;
  upcoming: {
    id: string;
    title: string;
    startAt: string;
    location: string;
    imageUrl?: string | null;
    sold: number;
    capacity: number;
  }[];
}

function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-ticket border border-mist bg-stub p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide muted">{label}</p>
        <span className="text-ultra">{icon}</span>
      </div>
      <p className="nums mt-2 text-2xl font-extrabold">{value}</p>
      {hint && <p className="mt-0.5 text-xs muted">{hint}</p>}
    </div>
  );
}

export function OrganizerOverviewPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { money, number, dateTime } = useFormatters();

  const { data, isLoading, isError, refetch } = useQuery<Overview>({
    queryKey: ['organizer-overview'],
    queryFn: () => eventsApi.overview() as Promise<Overview>,
  });

  return (
    <div>
      <PageHeader
        title={t('org.greeting', { name: user?.name?.split(' ')[0] ?? '' })}
        subtitle={t('org.overviewSubtitle')}
        actions={
          <Link to="/organizer/events/new">
            <Button>
              <CalendarPlus className="h-4 w-4" aria-hidden />
              {t('org.create')}
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-ticket" />
          ))}
        </div>
      ) : isError || !data ? (
        <ErrorState message={t('org.loadingError')} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label={t('org.revenue')}
              value={money(data.revenue)}
              hint={`${number(data.payments)} ${t('org.sales').toLowerCase()}`}
              icon={<CircleDollarSign className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('org.ticketsSold')}
              value={number(data.ticketsSold)}
              hint={`${number(data.capacity)} ${t('org.capacity').toLowerCase()}`}
              icon={<TicketIcon className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('org.occupancy')}
              value={`${data.occupancyPercent}%`}
              hint={`${number(data.checkedIn)} ${t('org.checkedIn').toLowerCase()}`}
              icon={<Gauge className="h-4 w-4" aria-hidden />}
            />
            <Stat
              label={t('org.eventsCount')}
              value={number(data.events)}
              hint={`${data.published} ${t('org.published').toLowerCase()} · ${data.drafts} ${t('org.drafts').toLowerCase()}`}
              icon={<CalendarDays className="h-4 w-4" aria-hidden />}
            />
          </div>

          {data.pendingApproval > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-ticket border border-marigold/60 bg-stub px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                <Chip tone="marigold">{data.pendingApproval}</Chip>
                {t('org.pendingApproval')}
              </p>
              <Link to="/organizer/events" className="link text-sm font-semibold">
                {t('org.myEvents')}
              </Link>
            </div>
          )}

          <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <h2 className="text-lg font-bold">{t('org.upcoming')}</h2>
                <Link to="/organizer/events" className="link text-sm font-semibold">
                  {t('org.myEvents')}
                </Link>
              </div>

              {data.upcoming.length === 0 ? (
                <EmptyState
                  title={t('org.noUpcoming')}
                  description={t('org.noEventsHint')}
                  action={
                    <Link to="/organizer/events/new">
                      <Button>{t('org.create')}</Button>
                    </Link>
                  }
                  icon={<CalendarDays className="h-5 w-5" />}
                />
              ) : (
                <ul className="divide-y divide-mist overflow-hidden rounded-ticket border border-mist bg-stub">
                  {data.upcoming.map((event) => {
                    const percent = event.capacity
                      ? Math.round((event.sold / event.capacity) * 100)
                      : 0;
                    return (
                      <li key={event.id}>
                        <Link
                          to={`/organizer/events/${event.id}/dashboard`}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-surface"
                        >
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[10px]">
                            {event.imageUrl ? (
                              <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="cover-fallback h-full w-full" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-1 text-sm font-semibold">{event.title}</p>
                            <p className="mt-0.5 line-clamp-1 text-xs muted">
                              {dateTime(event.startAt)} · {event.location}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-mist">
                                <div
                                  className="h-full rounded-full bg-ultra"
                                  style={{ width: `${Math.min(100, percent)}%` }}
                                />
                              </div>
                              <span className="nums text-[11px] muted">
                                {event.sold}/{event.capacity}
                              </span>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted rtl:rotate-180" aria-hidden />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <aside className="space-y-3">
              <div className="rounded-ticket border border-mist bg-stub p-4">
                <h2 className="text-sm font-bold">{t('org.gateProgress')}</h2>
                <p className="nums mt-1 text-3xl font-extrabold">
                  {number(data.checkedIn)}
                  <span className="text-base font-semibold muted"> / {number(data.ticketsSold)}</span>
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist">
                  <div
                    className="h-full rounded-full bg-granted"
                    style={{
                      width: `${data.ticketsSold ? Math.round((data.checkedIn / data.ticketsSold) * 100) : 0}%`,
                    }}
                  />
                </div>
                <Link
                  to="/scanner"
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-ultra hover:underline"
                >
                  <ScanLine className="h-4 w-4" aria-hidden />
                  {t('scanner.title')}
                </Link>
              </div>

              <div className="rounded-ticket border border-mist bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide muted">
                  {t('org.bookings')}
                </p>
                <p className="nums mt-1 text-2xl font-extrabold">{number(data.bookings)}</p>
                <Link
                  to="/organizer/events"
                  className="mt-2 inline-flex text-sm font-semibold text-ultra hover:underline"
                >
                  {t('org.myEvents')}
                </Link>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
