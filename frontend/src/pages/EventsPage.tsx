import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronDown, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import clsx from 'clsx';
import { eventsApi } from '../lib/api';
import type { EventQuery } from '../lib/api';
import { EventCard } from '../components/EventCard';
import { Button } from '../components/ui/Button';
import { Field, Input, Select } from '../components/ui/Input';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/Feedback';

const CATEGORIES = ['conference', 'workshop', 'concert', 'sports', 'exhibition'] as const;

interface FilterState {
  search: string;
  category: string;
  location: string;
  dateFrom: string;
  dateTo: string;
  maxPrice: string;
  sort: string;
}

const emptyFilters: FilterState = {
  search: '',
  category: '',
  location: '',
  dateFrom: '',
  dateTo: '',
  maxPrice: '',
  sort: 'date',
};

export function EventsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<FilterState>(() => ({
    search: params.get('search') ?? '',
    category: params.get('category') ?? '',
    location: params.get('location') ?? '',
    dateFrom: params.get('dateFrom') ?? '',
    dateTo: params.get('dateTo') ?? '',
    maxPrice: params.get('maxPrice') ?? '',
    sort: params.get('sort') ?? 'date',
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);

  const paramString = params.toString();
  useEffect(() => {
    setForm({
      search: params.get('search') ?? '',
      category: params.get('category') ?? '',
      location: params.get('location') ?? '',
      dateFrom: params.get('dateFrom') ?? '',
      dateTo: params.get('dateTo') ?? '',
      maxPrice: params.get('maxPrice') ?? '',
      sort: params.get('sort') ?? 'date',
    });
  }, [paramString]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = Math.max(1, Number(params.get('page') ?? 1));

  const query = useMemo<EventQuery>(
    () => ({
      search: params.get('search') || undefined,
      category: params.get('category') || undefined,
      location: params.get('location') || undefined,
      dateFrom: params.get('dateFrom') || undefined,
      dateTo: params.get('dateTo') || undefined,
      maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
      sort: params.get('sort') || 'date',
      page,
      limit: 9,
    }),
    [paramString, page], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['events', query],
    queryFn: () => eventsApi.list(query),
  });

  const apply = (e: FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (form.search.trim()) next.set('search', form.search.trim());
    if (form.category) next.set('category', form.category);
    if (form.location.trim()) next.set('location', form.location.trim());
    if (form.dateFrom) next.set('dateFrom', form.dateFrom);
    if (form.dateTo) next.set('dateTo', form.dateTo);
    if (form.maxPrice) next.set('maxPrice', form.maxPrice);
    if (form.sort && form.sort !== 'date') next.set('sort', form.sort);
    setParams(next);
  };

  const reset = () => {
    setForm(emptyFilters);
    setParams({});
  };

  const goToPage = (next: number) => {
    const copy = new URLSearchParams(params);
    if (next <= 1) copy.delete('page');
    else copy.set('page', String(next));
    setParams(copy);
  };

  return (
    <div className="page py-8 lg:py-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold sm:text-4xl">{t('events.title')}</h1>
        <p className="mt-2 text-sm muted sm:text-base">{t('events.subtitle')}</p>
      </header>

      <form onSubmit={apply} className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
        <div className={clsx('flex items-center gap-2', filtersOpen ? 'mb-4' : 'lg:mb-4')}>
          <SlidersHorizontal className="h-4 w-4 text-ultra" aria-hidden />
          <h2 className="text-sm font-semibold">{t('events.filters')}</h2>
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="event-filters"
            className="ms-auto inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-ultra lg:hidden"
          >
            {t(filtersOpen ? 'events.hideFilters' : 'events.showFilters')}
            <ChevronDown
              className={clsx('h-4 w-4 transition-transform', filtersOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
        </div>
        <div
          id="event-filters"
          className={clsx(
            'grid gap-3 sm:grid-cols-2 lg:grid-cols-4',
            !filtersOpen && 'hidden lg:grid',
          )}
        >
          <Field label={t('common.search')} htmlFor="filter-search" className="sm:col-span-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <Input
                id="filter-search"
                value={form.search}
                onChange={(e) => setForm({ ...form, search: e.target.value })}
                placeholder={t('events.searchPlaceholder')}
                className="ps-9"
              />
            </div>
          </Field>
          <Field label={t('events.category')} htmlFor="filter-category">
            <Select
              id="filter-category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="">{t('home.anyCategory')}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('events.location')} htmlFor="filter-location">
            <Input
              id="filter-location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder={t('events.locationPlaceholder')}
            />
          </Field>
          <Field label={t('events.dateFrom')} htmlFor="filter-from">
            <Input
              id="filter-from"
              type="date"
              value={form.dateFrom}
              onChange={(e) => setForm({ ...form, dateFrom: e.target.value })}
            />
          </Field>
          <Field label={t('events.dateTo')} htmlFor="filter-to">
            <Input
              id="filter-to"
              type="date"
              value={form.dateTo}
              onChange={(e) => setForm({ ...form, dateTo: e.target.value })}
            />
          </Field>
          <Field label={t('events.maxPrice')} htmlFor="filter-price">
            <Input
              id="filter-price"
              type="number"
              min={0}
              inputMode="numeric"
              value={form.maxPrice}
              onChange={(e) => setForm({ ...form, maxPrice: e.target.value })}
              placeholder="EGP"
            />
          </Field>
          <Field label={t('events.sortBy')} htmlFor="filter-sort">
            <Select
              id="filter-sort"
              value={form.sort}
              onChange={(e) => setForm({ ...form, sort: e.target.value })}
            >
              <option value="date">{t('events.sortDate')}</option>
              <option value="priceAsc">{t('events.sortPriceAsc')}</option>
              <option value="priceDesc">{t('events.sortPriceDesc')}</option>
              <option value="newest">{t('events.sortNewest')}</option>
            </Select>
          </Field>
        </div>
        <div
          className={clsx(
            'mt-4 flex flex-wrap items-center gap-2',
            !filtersOpen && 'hidden lg:flex',
          )}
        >
          <Button type="submit">{t('events.apply')}</Button>
          <Button type="button" variant="quiet" onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            {t('events.reset')}
          </Button>
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between">
        <p className="text-sm font-medium muted">
          {data ? t('events.count', { count: data.total }) : t('common.loading')}
        </p>
        {data && data.totalPages > 1 && (
          <p className="nums text-sm muted">
            {t('common.page', { page: data.page, total: data.totalPages })}
          </p>
        )}
      </div>

      <div className="mt-4">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[340px] w-full rounded-ticket" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState message={t('events.loadingError')} onRetry={() => void refetch()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title={t('events.noEvents')}
            description={t('events.noEventsHint')}
            action={
              <Button variant="secondary" onClick={reset}>
                {t('events.reset')}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
          <Button
            variant="secondary"
            size="sm"
            disabled={data.page <= 1}
            onClick={() => goToPage(data.page - 1)}
          >
            {t('common.previous')}
          </Button>
          <span className="nums text-sm muted">
            {t('common.page', { page: data.page, total: data.totalPages })}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={data.page >= data.totalPages}
            onClick={() => goToPage(data.page + 1)}
          >
            {t('common.next')}
          </Button>
        </nav>
      )}
    </div>
  );
}
