import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { bookingsApi, describeError, eventsApi } from '../lib/api';
import { mapsLink, useFormatters } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { TicketShape } from '../components/ui/TicketShape';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/Feedback';

export function EventDetailsPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { money, dateTime, weekday, time, number } = useFormatters();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  const { data: event, isLoading, isError, refetch } = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  const selected = useMemo(
    () =>
      event
        ? event.ticketTypes
            .map((type) => ({ type, quantity: quantities[type.id] ?? 0 }))
            .filter((row) => row.quantity > 0)
        : [],
    [event, quantities],
  );

  const total = selected.reduce((sum, row) => sum + row.type.price * row.quantity, 0);
  const count = selected.reduce((sum, row) => sum + row.quantity, 0);

  const mutation = useMutation({
    mutationFn: () =>
      bookingsApi.create(
        id,
        selected.map((row) => ({ ticketTypeId: row.type.id, quantity: row.quantity })),
      ),
    onSuccess: (booking) => {
      if (booking.status === 'CONFIRMED') {
        navigate(`/bookings/${booking.id}/confirmed`);
      } else {
        navigate(`/checkout/${booking.id}`);
      }
    },
    onError: (err) => setError(describeError(err, t)),
  });

  const changeQuantity = (typeId: string, delta: number, max: number) => {
    setError(null);
    setQuantities((prev) => {
      const current = prev[typeId] ?? 0;
      const next = Math.max(0, Math.min(max, current + delta));
      return { ...prev, [typeId]: next };
    });
  };

  const book = () => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/events/${id}`)}`);
      return;
    }
    if (count === 0) {
      setError(t('event.chooseOne'));
      return;
    }
    mutation.mutate();
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(t('event.linkCopied'));
    } catch {
      toast.error(t('errors.generic'));
    }
  };

  if (isLoading) {
    return (
      <div className="page py-8">
        <Skeleton className="h-4 w-28" />
        <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_380px]">
          <div>
            <Skeleton className="h-64 w-full rounded-ticket sm:h-96" />
            <Skeleton className="mt-6 h-9 w-3/4" />
            <Skeleton className="mt-3 h-4 w-1/2" />
            <Skeleton className="mt-6 h-32 w-full rounded-ticket" />
          </div>
          <Skeleton className="h-[460px] w-full rounded-ticket" />
        </div>
      </div>
    );
  }

  if (isError || !event) {
    return (
      <div className="page py-16">
        <ErrorState
          title={t('event.notFound')}
          message={t('event.notFoundHint')}
          onRetry={() => void refetch()}
        />
        <div className="mt-6 text-center">
          <Link to="/events">
            <Button variant="secondary">{t('event.back')}</Button>
          </Link>
        </div>
      </div>
    );
  }

  const now = Date.now();
  const ended = new Date(event.startAt).getTime() <= now;
  const availability = event.ticketTypes.reduce((s, tt) => s + tt.available, 0);
  const soldOut = availability === 0;
  const isFree = event.ticketTypes.length > 0 && event.ticketTypes.every((tt) => tt.price === 0);

  return (
    <div className="page py-6 lg:py-10">
      <Link
        to="/events"
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ultra hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
        {t('event.back')}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <article>
          <div className="relative h-60 overflow-hidden rounded-ticket border border-mist sm:h-96">
            {event.imageUrl ? (
              <img src={event.imageUrl} alt={event.title} className="h-full w-full object-cover" />
            ) : (
              <div className="cover-fallback h-full w-full" aria-hidden />
            )}
            <div className="absolute start-4 top-4">
              <Chip tone="marigold">{t(`categories.${event.category}`)}</Chip>
            </div>
          </div>

          <div className="mt-6">
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{event.title}</h1>
            <p className="mt-3 flex items-center gap-2 text-sm muted">
              <span className="font-semibold text-ink">
                {event.organizer?.organizationName || event.organizer?.name}
              </span>
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-ticket border border-mist bg-stub p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ultra">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                {t('event.when')}
              </p>
              <p className="mt-1.5 font-semibold">{weekday(event.startAt)}</p>
              <p className="nums text-sm muted">
                {dateTime(event.startAt)} — {time(event.endAt)}
              </p>
            </div>
            <div className="rounded-ticket border border-mist bg-stub p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ultra">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {t('event.where')}
              </p>
              <p className="mt-1.5 font-semibold">{event.location}</p>
              <a
                href={mapsLink(event.location)}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-sm text-ultra hover:underline"
              >
                {t('event.map')}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          </div>

          <section className="mt-8">
            <h2 className="text-xl font-bold">{t('event.about')}</h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[15px] leading-relaxed muted">
              {event.description}
            </p>
          </section>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-mist bg-stub px-3 py-1.5 text-xs font-medium">
              <ShieldCheck className="h-4 w-4 text-granted" aria-hidden />
              {event.refundable
                ? event.refundDeadlineHours > 0
                  ? t('event.refundPolicy', { hours: event.refundDeadlineHours })
                  : t('event.refundNoDeadline')
                : t('event.nonRefundable')}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void share()}>
              <Share2 className="h-4 w-4" aria-hidden />
              {t('event.share')}
            </Button>
          </div>
        </article>

        <aside className="lg:sticky lg:top-24">
          <TicketShape perforation="calc(100% - 140px)" className="flex flex-col">
            <div className="p-5 pb-4">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <TicketIcon className="h-4 w-4 text-ultra" aria-hidden />
                {t('event.ticketPicker')}
              </h2>

              {ended || event.status !== 'PUBLISHED' ? (
                <p className="mt-4 rounded-control bg-surface p-4 text-sm muted">
                  {event.status === 'CANCELLED' ? t('event.cancelled') : t('event.ended')}
                </p>
              ) : (
                <div className="mt-3 divide-y divide-mist">
                  {event.ticketTypes.map((type) => {
                    const max = Math.min(type.maxPerOrder, type.available);
                    const qty = quantities[type.id] ?? 0;
                    const saleOpen = now >= new Date(type.saleStart).getTime() && now <= new Date(type.saleEnd).getTime();
                    const disabled = type.available <= 0 || !saleOpen;
                    return (
                      <div key={type.id} className="py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">{type.name}</p>
                            <p className="mt-0.5 text-xs muted">
                              {type.available <= 0
                                ? t('event.availabilityNone')
                                : type.available <= 20
                                  ? t('event.availabilityLast', { count: type.available })
                                  : t('event.availabilityAvailable', { count: type.available })}
                            </p>
                            <p className="mt-0.5 text-[11px] muted">
                              {t('event.maxPerOrder', { count: type.maxPerOrder })}
                            </p>
                          </div>
                          <p className="nums shrink-0 text-sm font-bold">
                            {type.price === 0 ? t('common.free') : money(type.price)}
                          </p>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-3">
                          <span className="text-xs muted">
                            {!saleOpen
                              ? now < new Date(type.saleStart).getTime()
                                ? t('event.salesNotStarted', { date: dateTime(type.saleStart) })
                                : t('event.salesEnded')
                              : ''}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => changeQuantity(type.id, -1, max)}
                              disabled={qty <= 0 || disabled}
                              aria-label={t('common.decrease')}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-mist disabled:opacity-40"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="nums w-8 text-center text-sm font-semibold" aria-live="polite">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => changeQuantity(type.id, 1, max)}
                              disabled={qty >= max || disabled}
                              aria-label={t('common.increase')}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-mist disabled:opacity-40"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-3 px-5 pb-5 pt-3" style={{ minHeight: 140 }}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium muted">{t('common.total')}</span>
                <span className="nums text-xl font-bold">{isFree && count > 0 ? t('common.free') : money(total)}</span>
              </div>
              {error && (
                <p className="text-sm text-invalid" role="alert">
                  {error}
                </p>
              )}
              <Button
                size="lg"
                fullWidth
                loading={mutation.isPending}
                disabled={ended || soldOut || event.status !== 'PUBLISHED' || (Boolean(user) && count === 0)}
                onClick={book}
              >
                {!user
                  ? t('event.loginToBook')
                  : soldOut
                    ? t('common.soldOut')
                    : t('event.bookTickets', { count })}
              </Button>
              <p className="text-center text-[11px] muted">{t('event.doorsOpen', { time: time(event.startAt) })}</p>
            </div>
          </TicketShape>

          {event.status === 'PENDING_APPROVAL' && (
            <p className="mt-3 text-center text-xs muted">{t('event.pendingApproval')}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
