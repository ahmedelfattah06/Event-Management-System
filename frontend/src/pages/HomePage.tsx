import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarDays, MapPin, Search } from 'lucide-react';
import { eventsApi } from '../lib/api';
import { useFormatters, clockFromMs } from '../lib/format';
import { useCountdown } from '../hooks/useCountdown';
import type { Event } from '../lib/types';
import { EventCard } from '../components/EventCard';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { TicketShape } from '../components/ui/TicketShape';
import { Skeleton } from '../components/ui/Feedback';
import { Chip } from '../components/ui/Chip';

const CATEGORIES = ['conference', 'workshop', 'concert', 'sports', 'exhibition'] as const;

function NextUpTicket({ event }: { event: Event }) {
  const { t } = useTranslation();
  const { money, weekday, time } = useFormatters();
  const { remaining } = useCountdown(event.startAt);
  const minPrice = event.minPrice ?? Math.min(...event.ticketTypes.map((tt) => tt.price), 0);
  const isFree = event.isFree ?? event.ticketTypes.every((tt) => tt.price === 0);

  return (
    <div className="mx-auto w-full max-w-[350px] rotate-2 sm:rotate-[2.5deg]">
      <TicketShape perforation="calc(100% - 78px)" className="shadow-lift">
        <div className="relative h-36 overflow-hidden rounded-t-[13px]">
          {event.imageUrl ? (
            <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="cover-fallback h-full w-full" aria-hidden />
          )}
          <div className="absolute inset-x-0 bottom-0 bg-[#15173B]/85 px-5 py-2 text-[#F7F4EC]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-marigold">
              {t('home.nextUp')}
            </span>
          </div>
        </div>
        <div className="px-5 pb-4 pt-4">
          <p className="text-xs font-medium muted">
            {weekday(event.startAt)} <span className="nums">{time(event.startAt)}</span>
          </p>
          <h3 className="mt-1 line-clamp-2 text-lg font-bold leading-snug">{event.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-1">{event.location}</span>
          </p>
        </div>
        <div className="flex items-center justify-between px-5 pb-4" style={{ minHeight: 78 }}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide muted">
              {t('home.countdownLabel')}
            </p>
            <p className="nums text-xl font-bold tabular-nums">{clockFromMs(remaining)}</p>
          </div>
          <div className="text-end">
            <p className="text-[10px] font-semibold uppercase tracking-wide muted">
              {t('common.price')}
            </p>
            <p className="nums text-lg font-bold">
              {isFree ? t('common.free') : money(minPrice)}
            </p>
          </div>
        </div>
      </TicketShape>
    </div>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['events', 'home'],
    queryFn: () => eventsApi.list({ limit: 6, sort: 'date' }),
  });

  const items = data?.items ?? [];
  const next = useMemo(
    () => items.find((e) => new Date(e.startAt) > new Date()) ?? items[0],
    [items],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category) params.set('category', category);
    if (date) params.set('dateFrom', date);
    navigate(`/events?${params.toString()}`);
  };

  return (
    <>
      <section className="border-b border-mist">
        <div className="page grid items-center gap-10 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
          <div>
            <h1 className="max-w-[16ch] text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-[64px]">
              {t('home.heroTitle')}
            </h1>
            <p className="mt-5 max-w-xl text-base muted sm:text-lg">{t('home.heroSubtitle')}</p>

            <form onSubmit={submit} className="mt-8 rounded-ticket border border-mist bg-stub p-2 shadow-lift sm:p-2.5">
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <div className="relative sm:col-span-3">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden
                  />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('home.searchPlaceholder')}
                    aria-label={t('common.search')}
                    className="border-transparent bg-transparent ps-9"
                  />
                </div>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label={t('home.categoryLabel')}
                  className="w-full"
                >
                  <option value="">{t('home.anyCategory')}</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`categories.${c}`)}
                    </option>
                  ))}
                </Select>
                <div className="relative">
                  <CalendarDays
                    className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden
                  />
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    aria-label={t('home.dateLabel')}
                    className="ps-9"
                  />
                </div>
                <Button type="submit" size="lg" className="sm:min-w-[140px]">
                  {t('home.search')}
                </Button>
              </div>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              {CATEGORIES.map((c) => (
                <Link
                  key={c}
                  to={`/events?category=${c}`}
                  className="rounded-full border border-mist bg-stub px-3 py-1.5 text-xs font-semibold hover:border-ultra hover:text-ultra"
                >
                  {t(`categories.${c}`)}
                </Link>
              ))}
            </div>
          </div>

          <div className="hidden lg:block">
            {next ? (
              <NextUpTicket event={next} />
            ) : (
              <div className="mx-auto h-[330px] w-full max-w-[350px] rounded-ticket border border-dashed border-mist" />
            )}
          </div>
        </div>
      </section>

      <section className="page py-14">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">{t('home.happeningSoon')}</h2>
          </div>
          <Link to="/events" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ultra hover:underline">
            {t('home.viewAll')}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={i === 0 ? 'lg:col-span-7' : 'lg:col-span-5'}>
                <Skeleton className="h-[330px] w-full rounded-ticket" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-ticket border border-mist bg-stub p-8 text-center text-sm muted">
            {t('events.loadingError')}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ticket border border-dashed border-mist p-10 text-center">
            <h3 className="text-lg font-semibold">{t('home.empty')}</h3>
            <p className="mt-1 text-sm muted">{t('home.emptyHint')}</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
            {items.map((event, index) => {
              const spans = ['lg:col-span-7', 'lg:col-span-5', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-5'];
              return (
                <div key={event.id} className={spans[index % spans.length]}>
                  <EventCard event={event} featured={index === 0} />
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section id="how" className="border-y border-mist bg-stub scroll-mt-20">
        <div className="page py-14 lg:py-20">
          <h2 className="max-w-2xl text-2xl font-bold sm:text-3xl">{t('home.howTitle')}</h2>
          <p className="mt-2 max-w-2xl text-sm muted sm:text-base">{t('home.howSubtitle')}</p>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              { title: t('home.step1Title'), text: t('home.step1Text') },
              { title: t('home.step2Title'), text: t('home.step2Text') },
              { title: t('home.step3Title'), text: t('home.step3Text') },
            ].map((step, i) => (
              <li key={step.title} className="border-t-2 border-mist pt-5">
                <span className="nums inline-flex h-8 w-8 items-center justify-center rounded-full bg-marigold text-sm font-bold text-[#15173B]">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="page py-14">
        <div className="grid items-center gap-8 rounded-ticket border border-mist bg-surface px-6 py-10 sm:px-10 lg:grid-cols-[1.3fr_0.7fr]">
          <div>
            <h2 className="max-w-xl text-2xl font-bold sm:text-3xl">{t('home.forOrganizers')}</h2>
            <p className="mt-3 max-w-xl text-sm muted sm:text-base">{t('home.organizerText')}</p>
          </div>
          <div className="lg:text-end">
            <Link to="/register?role=ORGANIZER">
              <Button size="lg">{t('home.organizerCta')}</Button>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
