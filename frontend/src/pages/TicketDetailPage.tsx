import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  Download,
  MapPin,
  QrCode,
  UserRound,
} from 'lucide-react';
import { ticketsApi } from '../lib/api';
import { mapsLink, useFormatters } from '../lib/format';
import { TicketShape } from '../components/ui/TicketShape';
import { Button } from '../components/ui/Button';
import { Chip, TicketStatusChip } from '../components/ui/Chip';
import { ErrorState, PageLoader } from '../components/ui/Feedback';

export function TicketDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { money, dateTime, time, date } = useFormatters();

  const { data: ticket, isLoading, isError, refetch } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => ticketsApi.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  if (isLoading) return <PageLoader />;
  if (isError || !ticket) {
    return (
      <div className="page py-12">
        <ErrorState
          title={t('tickets.notFound')}
          message={t('event.notFoundHint')}
          onRetry={() => void refetch()}
        />
        <div className="mt-6 text-center">
          <Link to="/tickets">
            <Button variant="secondary">{t('tickets.back')}</Button>
          </Link>
        </div>
      </div>
    );
  }

  const event = ticket.booking.event;
  const cancelled = ticket.status === 'CANCELLED';
  const used = ticket.status === 'USED';

  const pdf = () =>
    void ticketsApi
      .downloadPdf(ticket.id, `EMS-${ticket.ticketCode}.pdf`)
      .catch(() => toast.error(t('errors.generic')));
  const ics = () =>
    void ticketsApi
      .downloadIcs(ticket.id, `EMS-${event.title}.ics`)
      .catch(() => toast.error(t('errors.generic')));

  return (
    <div className="page py-6 lg:py-10">
      <Link
        to="/tickets"
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ultra hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
        {t('tickets.back')}
      </Link>

      <div className="mx-auto max-w-3xl">
        <TicketShape
          orientation="vertical"
          perforation="66%"
          className="flex shadow-lift"
          notchBg="var(--paper)"
        >
          <div className="pe-0 sm:pe-4" style={{ width: '66%' }}>
            <div className="relative h-36 overflow-hidden rounded-t-[13px] sm:h-44">
              {event.imageUrl ? (
                <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="cover-fallback h-full w-full" />
              )}
              <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
                <Chip tone="marigold">{t(`categories.${event.category}`)}</Chip>
                <TicketStatusChip
                  status={ticket.status}
                  label={
                    used ? t('tickets.used') : cancelled ? t('tickets.cancelled') : t('tickets.valid')
                  }
                />
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ultra">
                {t('tickets.scanAtGate')}
              </p>
              <h1 className="mt-1 text-xl font-extrabold leading-tight sm:text-2xl">{event.title}</h1>
              <p className="mt-1.5 flex items-start gap-1.5 text-sm muted">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{dateTime(event.startAt)}</span>
              </p>
              <a
                href={mapsLink(event.location)}
                target="_blank"
                rel="noreferrer"
                className="mt-1 flex items-start gap-1.5 text-sm muted hover:text-ultra"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="line-clamp-2">{event.location}</span>
              </a>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-mist pt-4 text-sm">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">
                    {t('tickets.holder')}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold">
                    <UserRound className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                    <span className="line-clamp-1">{ticket.holderName}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">
                    {t('org.type')}
                  </p>
                  <p className="mt-0.5 font-semibold">{ticket.ticketType.name}</p>
                  <p className="nums text-xs muted">{money(ticket.ticketType.price)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">
                    {t('org.issued')}
                  </p>
                  <p className="nums mt-0.5 text-xs">{date(ticket.issuedAt)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">
                    {t('tickets.bookingDetails')}
                  </p>
                  <Link
                    to={`/bookings/${ticket.bookingId}`}
                    className="mt-0.5 block text-xs font-semibold text-ultra hover:underline"
                  >
                    {ticket.bookingId.slice(0, 8).toUpperCase()}
                  </Link>
                </div>
              </div>

              {used && ticket.attendance && (
                <p className="mt-4 rounded-control bg-surface px-3 py-2 text-xs font-medium text-used">
                  {t('tickets.checkedInAt', { time: time(ticket.attendance.checkInTime) })}
                </p>
              )}
              {used && !ticket.attendance && (
                <p className="mt-4 rounded-control bg-surface px-3 py-2 text-xs font-medium text-used">
                  {t('tickets.usedNote')}
                </p>
              )}
              {cancelled && (
                <p className="mt-4 rounded-control bg-surface px-3 py-2 text-xs font-medium text-invalid">
                  {t('tickets.cancelledNote')}
                </p>
              )}
            </div>
          </div>

          <div
            className="flex flex-col items-center justify-center gap-3 p-3 text-center sm:p-4"
            style={{ width: '34%' }}
          >
            <div
              className={`relative rounded-[10px] border border-mist bg-white p-2 ${
                cancelled ? 'opacity-35 grayscale' : ''
              }`}
            >
              {ticket.qrDataUrl ? (
                <img
                  src={ticket.qrDataUrl}
                  alt={t('tickets.scanAtGate')}
                  className="h-20 w-20 sm:h-36 sm:w-36"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center sm:h-36 sm:w-36">
                  <QrCode className="h-8 w-8 text-[#5b5e85]" aria-hidden />
                </div>
              )}
              {cancelled && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="-rotate-12 rounded bg-white/90 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-invalid">
                    {t('tickets.cancelled')}
                  </span>
                </span>
              )}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide muted">
                {t('tickets.ticketCode')}
              </p>
              <p className="nums mt-0.5 break-all text-xs font-bold">{ticket.ticketCode}</p>
            </div>
            <p className="text-[10px] leading-snug muted">{t('tickets.qrNote')}</p>
          </div>
        </TicketShape>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button onClick={pdf} disabled={cancelled}>
            <Download className="h-4 w-4" aria-hidden />
            {t('tickets.pdf')}
          </Button>
          <Button variant="secondary" onClick={ics}>
            <CalendarPlus className="h-4 w-4" aria-hidden />
            {t('common.addToCalendar')}
          </Button>
          <Link to={`/bookings/${ticket.bookingId}`}>
            <Button variant="secondary">{t('tickets.bookingDetails')}</Button>
          </Link>
        </div>

        <div className="mt-8 rounded-ticket border border-mist bg-stub p-4 text-sm">
          <p className="font-semibold">{event.organizer?.organizationName || event.organizer?.name}</p>
          <p className="mt-1 text-xs muted">
            {event.refundable
              ? t('event.refundPolicy', { hours: event.refundDeadlineHours })
              : t('event.nonRefundable')}
          </p>
        </div>
      </div>
    </div>
  );
}
