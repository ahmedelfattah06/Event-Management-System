import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { CalendarDays, CreditCard, Ticket as TicketIcon, Timer } from 'lucide-react';
import { bookingsApi, describeError } from '../lib/api';
import { ticketsApi } from '../lib/api';
import { clockFromMs, useFormatters } from '../lib/format';
import { useCountdown } from '../hooks/useCountdown';
import type { Booking } from '../lib/types';
import { TicketCard } from '../components/TicketCard';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui/Feedback';

type Tab = 'upcoming' | 'past' | 'all';

function PendingBookingCard({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const { money, dateTime } = useFormatters();
  const { remaining, expired } = useCountdown(booking.expiresAt);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const queryClient = useQueryClient();

  const cancel = useMutation({
    mutationFn: () => bookingsApi.cancel(booking.id),
    onSuccess: () => {
      toast.success(t('tickets.released'));
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  if (expired) return null;

  const count = booking.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="rounded-ticket border border-marigold/60 bg-stub p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-used">
            <Timer className="h-3.5 w-3.5" aria-hidden />
            {t('tickets.pending')} · <span className="nums">{clockFromMs(remaining)}</span>
          </p>
          <h3 className="mt-1 line-clamp-1 text-base font-bold">{booking.event.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs muted">
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {dateTime(booking.event.startAt)}
            </span>
            <span className="flex items-center gap-1">
              <TicketIcon className="h-3.5 w-3.5" aria-hidden />
              {t('common.ticketCount', { count })}
            </span>
            <span className="nums font-semibold text-ink">{money(booking.totalAmount)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/checkout/${booking.id}`}>
            <Button size="sm">
              <CreditCard className="h-4 w-4" aria-hidden />
              {t('tickets.payNow')}
            </Button>
          </Link>
          <Button variant="quiet" size="sm" onClick={() => setConfirmOpen(true)}>
            {t('tickets.releaseHold')}
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('tickets.releaseTitle')}
        description={t('tickets.releaseBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
              {t('tickets.releaseHold')}
            </Button>
          </>
        }
      />
    </div>
  );
}

export function MyTicketsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('upcoming');

  const ticketsQuery = useQuery({ queryKey: ['my-tickets'], queryFn: ticketsApi.mine });
  const bookingsQuery = useQuery({ queryKey: ['my-bookings'], queryFn: bookingsApi.mine });

  const tickets = ticketsQuery.data ?? [];
  const bookings = bookingsQuery.data ?? [];
  const now = Date.now();

  const pending = bookings.filter(
    (booking) => booking.status === 'PENDING' && new Date(booking.expiresAt).getTime() > now,
  );

  const filtered = useMemo(() => {
    const list = [...tickets];
    if (tab === 'all') {
      return list.sort(
        (a, b) =>
          new Date(b.booking.event.startAt).getTime() - new Date(a.booking.event.startAt).getTime(),
      );
    }
    const upcoming = list
      .filter((ticket) => new Date(ticket.booking.event.startAt).getTime() >= now)
      .sort(
        (a, b) =>
          new Date(a.booking.event.startAt).getTime() - new Date(b.booking.event.startAt).getTime(),
      );
    if (tab === 'upcoming') return upcoming;
    return list
      .filter((ticket) => new Date(ticket.booking.event.startAt).getTime() < now)
      .sort(
        (a, b) =>
          new Date(b.booking.event.startAt).getTime() - new Date(a.booking.event.startAt).getTime(),
      );
  }, [tickets, tab, now]);

  const upcomingCount = tickets.filter(
    (ticket) => new Date(ticket.booking.event.startAt).getTime() >= now,
  ).length;
  const pastCount = tickets.length - upcomingCount;
  const loading = ticketsQuery.isLoading || bookingsQuery.isLoading;
  const error = ticketsQuery.isError || bookingsQuery.isError;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'upcoming', label: t('tickets.upcoming'), count: upcomingCount },
    { key: 'past', label: t('tickets.past'), count: pastCount },
    { key: 'all', label: t('tickets.all'), count: tickets.length },
  ];

  return (
    <div className="page py-8 lg:py-12">
      <PageHeader
        title={t('tickets.title')}
        subtitle={t('tickets.subtitle')}
        actions={
          <Link to="/events">
            <Button variant="secondary">{t('tickets.browse')}</Button>
          </Link>
        }
      />

      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide muted">
            {t('tickets.pendingSection')}
            <Chip tone="marigold">{pending.length}</Chip>
          </h2>
          <div className="space-y-3">
            {pending.map((booking) => (
              <PendingBookingCard key={booking.id} booking={booking} />
            ))}
          </div>
        </section>
      )}

      <div
        className="mb-6 inline-flex rounded-full border border-mist bg-stub p-1"
        role="tablist"
        aria-label={t('tickets.title')}
      >
        {tabs.map(({ key, label, count }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${
              tab === key ? 'bg-ink text-paper' : 'text-ink hover:bg-surface'
            }`}
          >
            {label}
            <span className="nums text-xs opacity-70">{count}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[270px] w-full rounded-ticket" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={t('tickets.loadingError')}
          onRetry={() => {
            void ticketsQuery.refetch();
            void bookingsQuery.refetch();
          }}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('tickets.empty')}
          description={t('tickets.emptyHint')}
          action={
            <Link to="/events">
              <Button>{t('tickets.browse')}</Button>
            </Link>
          }
          icon={<TicketIcon className="h-5 w-5" />}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </div>
      )}
    </div>
  );
}
