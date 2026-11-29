import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  CreditCard,
  ExternalLink,
  MapPin,
  ReceiptText,
  Ticket as TicketIcon,
  Timer,
} from 'lucide-react';
import { bookingsApi, describeError } from '../lib/api';
import { clockFromMs, useFormatters } from '../lib/format';
import { useCountdown } from '../hooks/useCountdown';
import { TicketShape } from '../components/ui/TicketShape';
import { Button } from '../components/ui/Button';
import { BookingStatusChip, Chip, TicketStatusChip } from '../components/ui/Chip';
import { Dialog } from '../components/ui/Dialog';
import { ErrorState, PageHeader, PageLoader } from '../components/ui/Feedback';

const statusKey: Record<string, string> = {
  CONFIRMED: 'booking.confirmed',
  PENDING: 'booking.pending',
  CANCELLED: 'booking.cancelled',
  EXPIRED: 'booking.expired',
};

const ticketStatusKey: Record<string, string> = {
  VALID: 'tickets.valid',
  USED: 'tickets.used',
  CANCELLED: 'tickets.cancelled',
};

export function BookingDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { money, dateTime, date, time } = useFormatters();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: booking, isLoading, isError, refetch } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => bookingsApi.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  const { remaining } = useCountdown(booking?.expiresAt);

  const cancel = useMutation({
    mutationFn: () => bookingsApi.cancel(id),
    onSuccess: (result: { refunded?: boolean }) => {
      toast.success(result.refunded ? t('tickets.cancelSuccess') : t('tickets.cancelNoRefund'));
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['booking', id] });
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      void refetch();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  if (isLoading) return <PageLoader />;
  if (isError || !booking) {
    return (
      <div className="page py-12">
        <ErrorState message={t('booking.notFound')} onRetry={() => void refetch()} />
        <div className="mt-6 text-center">
          <Link to="/tickets">
            <Button variant="secondary">{t('booking.back')}</Button>
          </Link>
        </div>
      </div>
    );
  }

  const isPending = booking.status === 'PENDING';
  const isConfirmed = booking.status === 'CONFIRMED';
  const deadline = new Date(
    new Date(booking.event.startAt).getTime() - booking.event.refundDeadlineHours * 3600_000,
  );
  const canRefund = isConfirmed && booking.event.refundable && new Date() < deadline;
  const canCancel = isPending || canRefund;
  const count = booking.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="page py-6 lg:py-10">
      <PageHeader
        backTo="/tickets"
        backLabel={t('booking.back')}
        title={t('booking.title')}
        subtitle={`${t('checkout.bookingRef')} · ${booking.id.slice(0, 8).toUpperCase()}`}
        actions={
          <>
            {isPending && (
              <Link to={`/checkout/${booking.id}`}>
                <Button>
                  <CreditCard className="h-4 w-4" aria-hidden />
                  {t('tickets.payNow')}
                </Button>
              </Link>
            )}
            {canCancel && (
              <Button variant={isPending ? 'secondary' : 'danger'} onClick={() => setConfirmOpen(true)}>
                {isPending ? t('tickets.releaseHold') : t('tickets.cancelBooking')}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-5">
          <section className="rounded-ticket border border-mist bg-stub p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[10px]">
                  {booking.event.imageUrl ? (
                    <img src={booking.event.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="cover-fallback h-full w-full" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="line-clamp-2 text-lg font-bold">{booking.event.title}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm muted">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {dateTime(booking.event.startAt)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm muted">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="line-clamp-1">{booking.event.location}</span>
                  </p>
                </div>
              </div>
              <BookingStatusChip
                status={booking.status}
                label={t(statusKey[booking.status] ?? 'booking.status')}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-mist pt-3 text-xs muted">
              <span>{t('booking.created', { date: date(booking.createdAt) })}</span>
              {isPending && (
                <span className="flex items-center gap-1 font-semibold text-used">
                  <Timer className="h-3.5 w-3.5" aria-hidden />
                  {t('tickets.expiresIn', { time: clockFromMs(remaining) })}
                </span>
              )}
              {!isPending && booking.payment?.paidAt && (
                <span>{t('booking.paidWith')} {booking.payment.last4 ? `•••• ${booking.payment.last4}` : booking.payment.method}</span>
              )}
            </div>
          </section>

          <section className="rounded-ticket border border-mist bg-stub p-5">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <TicketIcon className="h-4 w-4 text-ultra" aria-hidden />
              {t('booking.items')}
            </h2>
            <div className="mt-3 divide-y divide-mist">
              {booking.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-medium">{item.ticketType.name}</p>
                    <p className="text-xs muted">
                      {item.quantity} × {money(item.unitPrice)}
                    </p>
                  </div>
                  <p className="nums font-semibold">{money(item.quantity * item.unitPrice)}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-mist pt-3">
              <span className="text-sm font-semibold">{t('booking.total')}</span>
              <span className="nums text-lg font-bold">
                {booking.totalAmount === 0 ? t('booking.free') : money(booking.totalAmount)}
              </span>
            </div>
          </section>

          {booking.tickets.length > 0 && (
            <section className="rounded-ticket border border-mist bg-stub p-5">
              <h2 className="text-base font-bold">{t('tickets.title')}</h2>
              <div className="mt-3 space-y-2">
                {booking.tickets.map((ticket) => (
                  <Link
                    key={ticket.id}
                    to={`/tickets/${ticket.id}`}
                    className="flex items-center justify-between gap-3 rounded-control border border-mist px-3 py-2.5 text-sm hover:border-ultra"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{ticket.ticketType.name}</p>
                      <p className="nums truncate text-xs muted">{ticket.ticketCode}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <TicketStatusChip
                        status={ticket.status}
                        label={t(ticketStatusKey[ticket.status] ?? 'tickets.valid')}
                      />
                      <ExternalLink className="h-4 w-4 text-muted" aria-hidden />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <TicketShape perforation="calc(100% - 116px)">
            <div className="p-5 pb-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide muted">
                <ReceiptText className="h-4 w-4" aria-hidden />
                {t('booking.status')}
              </h2>
              <div className="mt-3 flex items-center justify-between">
                <BookingStatusChip
                  status={booking.status}
                  label={t(statusKey[booking.status] ?? 'booking.status')}
                />
                <span className="nums text-sm font-bold">{money(booking.totalAmount)}</span>
              </div>
              <p className="mt-3 text-xs muted">{t('common.ticketCount', { count })}</p>

              {booking.payment && (
                <div className="mt-4 space-y-2 border-t border-mist pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="muted">{t('booking.paidWith')}</span>
                    <span className="font-medium">
                      {booking.payment.method}
                      {booking.payment.last4 ? ` ···· ${booking.payment.last4}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="muted">{t('booking.transaction')}</span>
                    <span className="nums truncate font-medium">{booking.payment.transactionRef}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="muted">{t('common.status')}</span>
                    <Chip tone={booking.payment.status === 'SUCCESS' ? 'granted' : booking.payment.status === 'REFUNDED' ? 'neutral' : 'invalid'}>
                      {booking.payment.status}
                    </Chip>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 px-5 pb-5 pt-4" style={{ minHeight: 116 }}>
              {booking.event.refundable ? (
                <p className="text-xs muted">
                  {t('tickets.cancelPolicy', { deadline: dateTime(deadline) })}
                </p>
              ) : (
                <p className="text-xs muted">{t('event.nonRefundable')}</p>
              )}
              {booking.event.status === 'CANCELLED' && (
                <p className="text-xs font-medium text-invalid">{t('event.cancelled')}</p>
              )}
              <Link to={`/events/${booking.eventId}`} className="link block text-xs font-semibold">
                {t('booking.viewEvent')}
              </Link>
              {booking.tickets[0]?.attendance && (
                <p className="text-[10px] muted">
                  {t('tickets.checkedInAt', {
                    time: time(booking.tickets[0].attendance.checkInTime),
                  })}
                </p>
              )}
            </div>
          </TicketShape>
        </aside>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={isPending ? t('tickets.releaseTitle') : t('tickets.cancelTitle')}
        description={isPending ? t('tickets.releaseBody') : t('tickets.cancelBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {isPending ? t('common.cancel') : t('tickets.keep')}
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
              {isPending ? t('tickets.releaseHold') : t('tickets.cancelBooking')}
            </Button>
          </>
        }
      />
    </div>
  );
}
