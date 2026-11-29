import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import clsx from 'clsx';
import type { Event } from '../lib/types';
import { useFormatters } from '../lib/format';
import { TicketShape } from './ui/TicketShape';
import { Chip } from './ui/Chip';

export function EventCard({ event, featured = false }: { event: Event; featured?: boolean }) {
  const { t } = useTranslation();
  const { money, weekday, time } = useFormatters();

  const availability = event.availability ?? event.ticketTypes.reduce((s, tt) => s + tt.available, 0);
  const soldOut = event.soldOut ?? availability === 0;
  const minPrice = event.minPrice ?? Math.min(...event.ticketTypes.map((tt) => tt.price), 0);
  const isFree = event.isFree ?? (event.ticketTypes.length > 0 && event.ticketTypes.every((tt) => tt.price === 0));
  const start = new Date(event.startAt);
  const day = new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(start);
  const month = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(start);

  return (
    <Link
      to={`/events/${event.id}`}
      className="group block h-full rounded-ticket"
      aria-label={event.title}
    >
      <TicketShape
        className={clsx(
          'flex h-full flex-col transition-colors group-hover:border-ultra',
          featured && 'sm:min-h-[430px]',
        )}
        perforation="calc(100% - 72px)"
      >
        <div
          className={clsx(
            'relative shrink-0 overflow-hidden rounded-t-[13px]',
            featured ? 'h-52 sm:h-64' : 'h-40',
          )}
        >
          {event.imageUrl ? (
            <img
              src={event.imageUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="cover-fallback h-full w-full" aria-hidden />
          )}
          <div className="absolute start-3 top-3">
            <Chip tone="marigold">{t(`categories.${event.category}`)}</Chip>
          </div>
          <div className="absolute end-3 top-3 rounded-[10px] border border-mist bg-stub px-2.5 py-1.5 text-center">
            <div className="nums text-lg font-bold leading-none">{day}</div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase text-muted">{month}</div>
          </div>
        </div>

        <div className="flex-1 px-5 pb-3 pt-4">
          <div className="flex items-center gap-2 text-xs font-medium muted">
            <span>{weekday(event.startAt)}</span>
            <span className="nums">{time(event.startAt)}</span>
          </div>
          <h3
            className={clsx(
              'mt-1.5 font-semibold leading-snug',
              featured ? 'text-xl sm:text-2xl' : 'text-[17px]',
            )}
          >
            {event.title}
          </h3>
          <p className="mt-1.5 flex items-start gap-1.5 text-sm muted">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-2">{event.location}</span>
          </p>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 px-5 pb-4 pt-2" style={{ minHeight: 72 }}>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide muted">
              {t('common.price')}
            </p>
            <p className="nums mt-0.5 text-lg font-bold">
              {isFree ? t('common.free') : t('common.from', { price: money(minPrice) })}
            </p>
          </div>
          <div className="text-end">
            {soldOut ? (
              <Chip tone="invalid">{t('common.soldOut')}</Chip>
            ) : availability <= 20 ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <span className="h-2 w-2 rounded-full bg-marigold" aria-hidden />
                {t('event.availabilityLast', { count: availability })}
              </span>
            ) : (
              <span className="text-xs muted">
                {t('event.availabilityAvailable', { count: availability })}
              </span>
            )}
          </div>
        </div>
      </TicketShape>
    </Link>
  );
}
