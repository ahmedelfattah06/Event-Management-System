import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  EyeOff,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { adminApi, describeError } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { AdminEvent } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { EventStatusChip } from '../../components/ui/Chip';
import { Field, Input, Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

const statusLabel: Record<string, string> = {
  DRAFT: 'org.statusDraft',
  PENDING_APPROVAL: 'org.statusPending',
  PUBLISHED: 'org.statusPublished',
  CANCELLED: 'org.statusCancelled',
  COMPLETED: 'org.statusCompleted',
};

const STATUSES = ['ALL', 'PENDING_APPROVAL', 'PUBLISHED', 'DRAFT', 'CANCELLED', 'COMPLETED'] as const;
type StatusFilter = (typeof STATUSES)[number];

export function AdminEventsPage() {
  const { t } = useTranslation();
  const { dateTime, number } = useFormatters();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['admin-events', status, debounced],
    queryFn: () =>
      adminApi.events({
        status: status === 'ALL' ? undefined : status,
        search: debounced || undefined,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-events'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
  };

  const approve = useMutation({
    mutationFn: (event: AdminEvent) => adminApi.approve(event.id),
    onSuccess: () => {
      toast.success(t('admin.eventApproved'));
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const unpublish = useMutation({
    mutationFn: (event: AdminEvent) => adminApi.unpublish(event.id),
    onSuccess: () => {
      toast.success(t('admin.unpublished'));
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const events = data ?? [];

  return (
    <div>
      <PageHeader
        title={t('admin.eventsTitle')}
        subtitle={t('admin.eventsHint')}
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refetch()} loading={isFetching}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            {t('common.refresh')}
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-ticket border border-mist bg-stub p-3 sm:flex-row sm:items-end">
        <Field label={t('common.search')} htmlFor="eventSearch" className="flex-1">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              id="eventSearch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchEvents')}
              className="ps-9"
              autoComplete="off"
            />
          </div>
        </Field>
        <Field label={t('admin.status')} htmlFor="statusFilter" className="sm:w-56">
          <Select
            id="statusFilter"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
          >
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {item === 'ALL' ? t('admin.allStatuses') : t(statusLabel[item])}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-control" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={t('errors.generic')} onRetry={() => void refetch()} />
      ) : events.length === 0 ? (
        <EmptyState title={t('admin.noEvents')} icon={<CalendarDays className="h-5 w-5" />} />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-ticket border border-mist bg-stub md:block">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('admin.event')}</th>
                  <th>{t('admin.organizer')}</th>
                  <th>{t('org.tableWhen')}</th>
                  <th>{t('admin.status')}</th>
                  <th>{t('admin.sold')}</th>
                  <th className="text-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const sold = event.ticketsSold ?? event.stats?.sold ?? 0;
                  return (
                    <tr key={event.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-14 shrink-0 overflow-hidden rounded-[8px]">
                            {event.imageUrl ? (
                              <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="cover-fallback h-full w-full" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="line-clamp-1 font-semibold">{event.title}</p>
                            <p className="line-clamp-1 text-xs muted">{event.location}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="line-clamp-1 text-sm">
                          {event.organizer?.organizationName || event.organizer?.name}
                        </p>
                        <p className="line-clamp-1 text-xs muted">{event.organizer?.email}</p>
                      </td>
                      <td className="whitespace-nowrap text-xs muted">{dateTime(event.startAt)}</td>
                      <td>
                        <EventStatusChip
                          status={event.status}
                          label={t(statusLabel[event.status] ?? 'common.status')}
                        />
                      </td>
                      <td>
                        <span className="nums text-sm">
                          {number(sold)}
                          <span className="muted"> / {number(event.capacity)}</span>
                        </span>
                        <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-mist">
                          <div
                            className="h-full rounded-full bg-ultra"
                            style={{
                              width: `${event.capacity ? Math.min(100, (sold / event.capacity) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1">
                          <Link to={`/events/${event.id}`}>
                            <Button variant="quiet" size="sm">
                              <ExternalLink className="h-4 w-4" aria-hidden />
                              {t('wizard.viewPublic')}
                            </Button>
                          </Link>
                          {event.status === 'PENDING_APPROVAL' && (
                            <Button
                              size="sm"
                              onClick={() => approve.mutate(event)}
                              loading={approve.isPending && approve.variables?.id === event.id}
                            >
                              <BadgeCheck className="h-4 w-4" aria-hidden />
                              {t('admin.approveEvent')}
                            </Button>
                          )}
                          {event.status === 'PUBLISHED' && (
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => unpublish.mutate(event)}
                              loading={unpublish.isPending && unpublish.variables?.id === event.id}
                            >
                              <EyeOff className="h-4 w-4 text-invalid" aria-hidden />
                              {t('admin.unpublish')}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {events.map((event) => {
              const sold = event.ticketsSold ?? event.stats?.sold ?? 0;
              return (
                <li key={event.id} className="rounded-ticket border border-mist bg-stub p-3">
                  <div className="flex gap-3">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-[8px]">
                      {event.imageUrl ? (
                        <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="cover-fallback h-full w-full" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-sm font-bold">{event.title}</p>
                        <EventStatusChip
                          status={event.status}
                          label={t(statusLabel[event.status] ?? 'common.status')}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs muted">
                        {event.organizer?.organizationName || event.organizer?.name}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs muted">
                        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {dateTime(event.startAt)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs muted">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="line-clamp-1">{event.location}</span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="nums">
                      {number(sold)} / {number(event.capacity)} {t('admin.sold').toLowerCase()}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 border-t border-mist pt-2">
                    <Link to={`/events/${event.id}`}>
                      <Button variant="quiet" size="sm">
                        {t('wizard.viewPublic')}
                      </Button>
                    </Link>
                    {event.status === 'PENDING_APPROVAL' && (
                      <Button size="sm" onClick={() => approve.mutate(event)}>
                        {t('admin.approveEvent')}
                      </Button>
                    )}
                    {event.status === 'PUBLISHED' && (
                      <Button variant="quiet" size="sm" onClick={() => unpublish.mutate(event)}>
                        {t('admin.unpublish')}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
