import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Download,
  MapPin,
  ScanLine,
} from 'lucide-react';
import { bookingsApi, ticketsApi } from '../lib/api';
import { useFormatters } from '../lib/format';
import { TicketShape } from '../components/ui/TicketShape';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { PageLoader, ErrorState } from '../components/ui/Feedback';

export function BookingConfirmedPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { money, dateTime } = useFormatters();

  const { data: booking, isLoading, isError } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => bookingsApi.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  const firstTicket = booking?.tickets[0];
  const { data: ticket } = useQuery({
    queryKey: ['ticket', firstTicket?.id],
    queryFn: () => ticketsApi.get(firstTicket!.id),
    enabled: Boolean(firstTicket?.id),
  });

  useEffect(() => {
    if (!booking) return;
    if (booking.status === 'PENDING') navigate(`/checkout/${booking.id}`, { replace: true });
    if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
      navigate(`/bookings/${booking.id}`, { replace: true });
    }
  }, [booking, navigate]);

  if (isLoading) return <PageLoader />;
  if (isError || !booking) {
    return (
      <div className="page py-12">
        <ErrorState message={t('booking.notFound')} />
      </div>
    );
  }

  const count = booking.items.reduce((sum, item) => sum + item.quantity, 0);
  const pdf = () => {
    if (!firstTicket) return;
    void ticketsApi
      .downloadPdf(firstTicket.id, `EMS-${firstTicket.ticketCode}.pdf`)
      .catch(() => toast.error(t('errors.generic')));
  };
  const ics = () => {
    if (!firstTicket) return;
    void ticketsApi
      .downloadIcs(firstTicket.id, `EMS-${booking.event.title}.ics`)
      .catch(() => toast.error(t('errors.generic')));
  };

  return (
    <div className="page py-10 lg:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ultra">
          {t('checkout.bookingRef')} · {booking.id.slice(0, 8).toUpperCase()}
        </p>
        <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">{t('checkout.successTitle')}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm muted sm:text-base">
          {t('checkout.successSubtitle')}
        </p>
      </div>

      <div className="mx-auto mt-9 max-w-xl">
        <TicketShape
          perforation="calc(100% - 178px)"
          className="tear-ticket shadow-lift"
          notchBg="var(--paper)"
        >
          <div className="relative h-36 overflow-hidden rounded-t-[13px] sm:h-44">
            {booking.event.imageUrl ? (
              <img src={booking.event.imageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="cover-fallback h-full w-full" />
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-[#15173B]/85 px-5 py-3 text-[#F7F4EC]">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-marigold">
                  {t('checkout.successTitle')}
                </p>
                <p className="truncate text-base font-bold sm:text-lg">{booking.event.title}</p>
              </div>
              <Chip tone="marigold">{t(`categories.${booking.event.category}`)}</Chip>
            </div>
          </div>

          <div className="grid gap-5 px-5 py-5 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6">
            <div className="space-y-2.5 text-sm">
              <p className="flex items-start gap-2">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-ultra" aria-hidden />
                <span className="font-semibold">{dateTime(booking.event.startAt)}</span>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ultra" aria-hidden />
                <span className="line-clamp-2">{booking.event.location}</span>
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {booking.items.map((item) => (
                  <Chip key={item.id} tone="neutral">
                    {item.quantity} × {item.ticketType.name}
                  </Chip>
                ))}
              </div>
              <p className="text-xs muted">
                {t('common.total')} · <span className="nums font-semibold text-ink">{money(booking.totalAmount)}</span>
              </p>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="rounded-[10px] border border-mist bg-white p-2">
                {ticket?.qrDataUrl ? (
                  <img
                    src={ticket.qrDataUrl}
                    alt={t('tickets.scanAtGate')}
                    className="h-32 w-32 sm:h-36 sm:w-36"
                  />
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center text-center text-xs text-[#5b5e85] sm:h-36 sm:w-36">
                    {t('common.loading')}
                  </div>
                )}
              </div>
              <p className="max-w-[150px] text-center text-[11px] muted">{t('tickets.qrNote')}</p>
            </div>
          </div>

          <div className="tear-stub border-t border-dashed border-mist px-5 pb-5 pt-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] muted">
                  {t('checkout.tearHint')}
                </p>
                <p className="nums mt-1 text-lg font-bold">
                  {t('common.ticketCount', { count })} · {firstTicket?.ticketCode ?? '—'}
                </p>
              </div>
              <ScanLine className="h-6 w-6 text-ultra" aria-hidden />
            </div>
          </div>
        </TicketShape>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to="/tickets">
            <Button size="lg" fullWidth>
              {t('checkout.viewTickets')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
          </Link>
          <Button variant="secondary" size="lg" onClick={pdf} disabled={!firstTicket}>
            <Download className="h-4 w-4" aria-hidden />
            {t('tickets.pdf')}
          </Button>
          <Button variant="secondary" size="lg" onClick={ics} disabled={!firstTicket}>
            <CalendarPlus className="h-4 w-4" aria-hidden />
            {t('common.addToCalendar')}
          </Button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
          <Link to={`/bookings/${booking.id}`} className="link">
            {t('tickets.bookingDetails')}
          </Link>
          <Link to={`/events/${booking.eventId}`} className="link">
            {t('booking.viewEvent')}
          </Link>
        </div>
      </div>
    </div>
  );
}
