import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarDays,
  Download,
  Gauge,
  MapPin,
  RefreshCw,
  Ticket as TicketIcon,
  Users,
} from 'lucide-react';
import { describeError, eventsApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { AdmitMarks } from '../../components/ui/AdmitMarks';
import { Button } from '../../components/ui/Button';
import { BookingStatusChip, Chip, EventStatusChip } from '../../components/ui/Chip';
import { ErrorState, PageHeader, PageLoader } from '../../components/ui/Feedback';

const statusLabel: Record<string, string> = {
  DRAFT: 'org.statusDraft',
  PENDING_APPROVAL: 'org.statusPending',
  PUBLISHED: 'org.statusPublished',
  CANCELLED: 'org.statusCancelled',
  COMPLETED: 'org.statusCompleted',
};

const bookingLabel: Record<string, string> = {
  CONFIRMED: 'booking.confirmed',
  PENDING: 'booking.pending',
  CANCELLED: 'booking.cancelled',
  EXPIRED: 'booking.expired',
};

const tooltipStyle = {
  background: 'var(--stub)',
  border: '1px solid var(--mist)',
  borderRadius: 10,
  fontSize: 12,
  color: 'var(--ink)',
};

export function EventDashboardPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { money, number, dateTime, time } = useFormatters();

  const { data, isLoading, isError, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ['event-dashboard', id],
    queryFn: () => eventsApi.dashboard(id),
    enabled: Boolean(id),
    retry: false,
    refetchInterval: 10_000,
  });

  if (isLoading) return <PageLoader />;
  if (isError || !data) {
    return <ErrorState message={t('org.loadingError')} onRetry={() => void refetch()} />;
  }

  const { event, totals } = data;
  const hasSales = data.salesByDay.some((day) => day.revenue > 0 || day.tickets > 0);
  const activeHours = data.checkInsByHour.filter((hour) => hour.count > 0);
  const checkedPercent = totals.ticketsSold
    ? Math.round((totals.checkedIn / totals.ticketsSold) * 100)
    : 0;

  const exportCsv = async () => {
    try {
      await eventsApi.exportCsv(id, `EMS-${event.title.replace(/\s+/g, '-')}-attendees.csv`);
      toast.success(t('org.exportCsv'));
    } catch (err) {
      toast.error(describeError(err, t));
    }
  };

  return (
    <div>
      <PageHeader
        backTo="/organizer/events"
        backLabel={t('wizard.backToEvents')}
        title={event.title}
        subtitle={`${dateTime(event.startAt)} · ${event.location}`}
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-mist bg-stub px-3 py-1.5 text-xs font-semibold text-granted">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-granted opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-granted" />
              </span>
              {t('org.liveRefresh')}
            </span>
            <Button variant="quiet" size="sm" onClick={() => void refetch()} loading={isFetching}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t('common.refresh')}
            </Button>
            <Link to={`/organizer/events/${id}/attendees`}>
              <Button variant="secondary" size="sm">
                <Users className="h-4 w-4" aria-hidden />
                {t('org.attendees')}
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => void exportCsv()}>
              <Download className="h-4 w-4" aria-hidden />
              {t('org.exportCsv')}
            </Button>
            <Link to={`/organizer/events/${id}`}>
              <Button size="sm">{t('org.editEvent')}</Button>
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs muted">
        <EventStatusChip status={event.status} label={t(statusLabel[event.status] ?? 'common.status')} />
        <Chip tone="neutral">
          <MapPin className="h-3 w-3" aria-hidden />
          {event.location}
        </Chip>
        <Chip tone="neutral">
          <CalendarDays className="h-3 w-3" aria-hidden />
          {dateTime(event.startAt)}
        </Chip>
        {totals.pendingBookings > 0 && (
          <Chip tone="marigold">{t('org.pendingHolds', { count: totals.pendingBookings })}</Chip>
        )}
        <span className="ms-auto nums text-[11px]">
          {t('common.live')} · {new Date(dataUpdatedAt).toLocaleTimeString()}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-ticket border border-mist bg-stub p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide muted">
            <TicketIcon className="h-3.5 w-3.5" aria-hidden />
            {t('org.ticketsSold')}
          </p>
          <p className="nums mt-2 text-2xl font-extrabold">{number(totals.ticketsSold)}</p>
          <p className="mt-0.5 text-xs muted">
            {totals.confirmedBookings} {t('org.bookings').toLowerCase()}
          </p>
        </div>
        <div className="rounded-ticket border border-mist bg-stub p-4">
          <p className="text-xs font-semibold uppercase tracking-wide muted">{t('org.revenue')}</p>
          <p className="nums mt-2 text-2xl font-extrabold">{money(totals.revenue)}</p>
          <p className="mt-0.5 text-xs muted">{t('booking.total')}</p>
        </div>
        <div className="rounded-ticket border border-mist bg-stub p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide muted">
            <Gauge className="h-3.5 w-3.5" aria-hidden />
            {t('org.occupancy')}
          </p>
          <p className="nums mt-2 text-2xl font-extrabold">{totals.occupancyPercent}%</p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-ultra" style={{ width: `${Math.min(100, totals.occupancyPercent)}%` }} />
          </div>
        </div>
        <div className="rounded-ticket border border-mist bg-stub p-4">
          <p className="text-xs font-semibold uppercase tracking-wide muted">{t('org.checkedIn')}</p>
          <p className="nums mt-2 text-2xl font-extrabold">
            {number(totals.checkedIn)}
            <span className="text-base font-semibold muted"> / {number(totals.ticketsSold)}</span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-granted" style={{ width: `${Math.min(100, checkedPercent)}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">{t('org.salesByDay')}</h2>
            <span className="text-xs muted">{t('org.revenue')}</span>
          </div>
          <div className="mt-4 h-56">
            {hasSales ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.salesByDay} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--ultra)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--ultra)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--mist)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value: string) => value.slice(8)}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                  />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={48} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(value) => dateTime(String(value))}
                    formatter={(value: number, name: string) => [
                      name === 'revenue' ? money(value) : number(value),
                      name === 'revenue' ? t('org.revenue') : t('org.ticketsSold'),
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--ultra)"
                    strokeWidth={2}
                    fill="url(#salesFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-full items-center justify-center text-sm muted">{t('org.noSales')}</p>
            )}
          </div>
        </section>

        <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
          <h2 className="text-base font-bold">{t('org.gateProgress')}</h2>
          <p className="mt-1 text-xs muted">
            {t('org.admitted', { checked: number(totals.checkedIn), sold: number(totals.ticketsSold) })}
          </p>
          <AdmitMarks
            className="mt-4 h-4"
            checked={totals.checkedIn}
            total={totals.ticketsSold}
            segments={36}
            label={t('org.admitted', {
              checked: number(totals.checkedIn),
              sold: number(totals.ticketsSold),
            })}
            filledClassName="bg-granted"
            emptyClassName="bg-mist"
          />
          <p className="nums mt-2 text-3xl font-extrabold">{checkedPercent}%</p>
          <div className="mt-4 h-40">
            {activeHours.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeHours} margin={{ top: 4, right: 4, bottom: 0, left: -28 }}>
                  <CartesianGrid stroke="var(--mist)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    tickFormatter={(value: number) => `${String(value).padStart(2, '0')}:00`}
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                  />
                  <YAxis tickLine={false} axisLine={false} fontSize={10} width={40} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="var(--marigold)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-full items-center justify-center text-sm muted">{t('org.noCheckIns')}</p>
            )}
          </div>
          <Link to="/scanner" className="link mt-2 inline-block text-sm font-semibold">
            {t('scanner.title')}
          </Link>
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">{t('org.byTicketType')}</h2>
            <span className="text-xs muted">{t('org.sales')}</span>
          </div>
          {data.byTicketType.length > 0 ? (
            <>
              <div className="mt-4 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.byTicketType}
                    layout="vertical"
                    margin={{ top: 0, right: 12, bottom: 0, left: 8 }}
                  >
                    <CartesianGrid stroke="var(--mist)" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      width={110}
                    />
                    <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => [number(value), t('org.ticketsSold')]} />
                    <Bar dataKey="sold" fill="var(--ultra)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 divide-y divide-mist">
                {data.byTicketType.map((type) => (
                  <li key={type.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium">{type.name}</span>
                    <span className="nums muted">
                      {number(type.sold)} / {number(type.quantity)} · {money(type.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-sm muted">{t('org.noData')}</p>
          )}
        </section>

        <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
          <h2 className="text-base font-bold">{t('org.latestCheckIns')}</h2>
          {data.latestCheckIns.length > 0 ? (
            <ul className="mt-3 divide-y divide-mist">
              {data.latestCheckIns.map((checkIn) => (
                <li key={checkIn.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{checkIn.name}</p>
                    <p className="truncate text-xs muted">
                      {checkIn.ticketType} · {checkIn.staff}
                    </p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="nums text-xs font-semibold">{time(checkIn.checkInTime)}</p>
                    <Chip tone={checkIn.method === 'QR' ? 'granted' : 'neutral'} className="mt-1">
                      {checkIn.method}
                    </Chip>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm muted">{t('org.noCheckIns')}</p>
          )}
        </section>
      </div>

      <section className="mt-5 overflow-hidden rounded-ticket border border-mist bg-stub">
        <div className="flex items-center justify-between gap-2 border-b border-mist px-4 py-3">
          <h2 className="text-base font-bold">{t('org.recentBookings')}</h2>
          <Link to={`/organizer/events/${id}/attendees`} className="link text-sm font-semibold">
            {t('org.viewAttendees')}
          </Link>
        </div>
        {data.recentBookings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('org.holder')}</th>
                  <th>{t('common.email')}</th>
                  <th>{t('org.ticket')}</th>
                  <th>{t('common.total')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('common.date')}</th>
                </tr>
              </thead>
              <tbody>
                {data.recentBookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="font-medium">{booking.name}</td>
                    <td className="text-xs muted">{booking.email}</td>
                    <td className="nums">{number(booking.tickets)}</td>
                    <td className="nums font-semibold">{money(booking.total)}</td>
                    <td>
                      <BookingStatusChip
                        status={booking.status}
                        label={t(bookingLabel[booking.status] ?? 'common.status')}
                      />
                    </td>
                    <td className="whitespace-nowrap text-xs muted">{dateTime(booking.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-5 text-sm muted">{t('org.noBookings')}</p>
        )}
      </section>

      {user?.role === 'ADMIN' && (
        <p className="mt-4 text-xs muted">
          {t('nav.admin')} · {event.id}
        </p>
      )}
    </div>
  );
}
