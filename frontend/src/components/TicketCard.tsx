import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, CalendarDays, MapPin, Ticket as TicketIcon } from 'lucide-react';
import type { Ticket } from '../lib/types';
import { useFormatters } from '../lib/format';
import { TicketShape } from './ui/TicketShape';
import { TicketStatusChip } from './ui/Chip';

export function TicketCard({ ticket }: { ticket: Ticket }) {
  const { t } = useTranslation();
  const { dateTime, time } = useFormatters();
  const event = ticket.booking.event;
  const dimmed = ticket.status !== 'VALID';

  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className="group block rounded-ticket"
      aria-label={event.title}
    >
      <TicketShape
        perforation="calc(100% - 66px)"
        className={`flex h-full flex-col transition-colors group-hover:border-ultra ${dimmed ? 'opacity-75' : ''}`}
      >
        <div className="flex gap-3 p-4 pb-3">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[10px]">
            {event.imageUrl ? (
              <img src={event.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <div className="cover-fallback h-full w-full" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ultra">
                {t(`categories.${event.category}`)}
              </p>
              <TicketStatusChip
                status={ticket.status}
                label={
                  ticket.status === 'USED'
                    ? t('tickets.used')
                    : ticket.status === 'CANCELLED'
                      ? t('tickets.cancelled')
                      : t('tickets.valid')
                }
              />
            </div>
            <h3 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug">{event.title}</h3>
            <p className="mt-1 flex items-center gap-1 text-xs muted">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {dateTime(event.startAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-4 text-xs muted">
          <span className="flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-1">{event.location}</span>
          </span>
          <span className="flex items-center gap-1">
            <TicketIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {ticket.ticketType.name}
          </span>
          <span className="nums ms-auto hidden sm:inline">{ticket.ticketCode}</span>
        </div>

        <div className="mt-auto flex items-center justify-between px-4 pb-3 pt-1" style={{ minHeight: 66 }}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] muted">
              {ticket.attendance
                ? t('tickets.checkedInAt', { time: time(ticket.attendance.checkInTime) })
                : t('tickets.ticketCode')}
            </p>
            <p className="nums truncate text-sm font-semibold">{ticket.ticketCode}</p>
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-ultra">
            {t('tickets.view')}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </span>
        </div>
      </TicketShape>
    </Link>
  );
}
