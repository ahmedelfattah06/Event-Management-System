import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  CalendarPlus,
  LayoutDashboard,
  MapPin,
  Pencil,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { describeError, eventsApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { Event } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Chip, EventStatusChip } from '../../components/ui/Chip';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

const statusLabel: Record<string, string> = {
  DRAFT: 'org.statusDraft',
  PENDING_APPROVAL: 'org.statusPending',
  PUBLISHED: 'org.statusPublished',
  CANCELLED: 'org.statusCancelled',
  COMPLETED: 'org.statusCompleted',
};

const filters = ['ALL', 'DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'CANCELLED'] as const;
type Filter = (typeof filters)[number];

export function OrganizerEventsPage() {
  const { t } = useTranslation();
  const { money, dateTime, number } = useFormatters();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [cancelTarget, setCancelTarget] = useState<Event | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Event | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['organizer-events'],
    queryFn: eventsApi.mine,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['organizer-events'] });
    void queryClient.invalidateQueries({ queryKey: ['organizer-overview'] });
  };

  const publish = useMutation({
    mutationFn: (id: string) => eventsApi.publish(id),
    onSuccess: (event) => {
      toast.success(
        event.status === 'PENDING_APPROVAL' ? t('org.submittedToast') : t('org.publishedToast'),
      );
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => eventsApi.cancel(id),
    onSuccess: () => {
      toast.success(t('org.cancelSuccess'));
      setCancelTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: () => {
      toast.success(t('org.deleteSuccess'));
      setDeleteTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const events = data ?? [];
  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: events.length };
    for (const event of events) map[event.status] = (map[event.status] ?? 0) + 1;
    return map;
  }, [events]);

  const filtered = filter === 'ALL' ? events : events.filter((event) => event.status === filter);

  const statusFilters: { key: Filter; label: string }[] = [
    { key: 'ALL', label: t('common.all') },
    { key: 'DRAFT', label: t('org.drafts') },
    { key: 'PENDING_APPROVAL', label: t('org.pendingApproval') },
    { key: 'PUBLISHED', label: t('org.published') },
    { key: 'CANCELLED', label: t('org.statusCancelled') },
  ];

  return (
    <div>
      <PageHeader
        title={t('org.myEvents')}
        subtitle={t('org.myEventsSubtitle')}
        actions={
          <Link to="/organizer/events/new">
            <Button>
              <CalendarPlus className="h-4 w-4" aria-hidden />
              {t('org.create')}
            </Button>
          </Link>
        }
      />

      <div className="mb-5 flex flex-wrap gap-1.5">
        {statusFilters.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
              filter === key
                ? 'border-ink bg-ink text-paper'
                : 'border-mist bg-stub text-ink hover:border-ultra'
            }`}
          >
            {label}
            <span className="nums text-xs opacity-70">{counts[key] ?? 0}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-ticket" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={t('org.loadingError')} onRetry={() => void refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('org.noEvents')}
          description={t('org.noEventsHint')}
          action={
            <Link to="/organizer/events/new">
              <Button>{t('org.create')}</Button>
            </Link>
          }
          icon={<CalendarDays className="h-5 w-5" />}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-ticket border border-mist bg-stub md:block">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('org.tableEvent')}</th>
                  <th>{t('org.tableWhen')}</th>
                  <th>{t('org.tableStatus')}</th>
                  <th>{t('org.tableSold')}</th>
                  <th className="text-end">{t('org.tableActions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((event) => {
                  const sold = event.stats?.sold ?? 0;
                  return (
                    <tr key={event.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[8px]">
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
                            style={{ width: `${event.capacity ? Math.min(100, (sold / event.capacity) * 100) : 0}%` }}
                          />
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1">
                          <Link to={`/organizer/events/${event.id}/dashboard`}>
                            <Button variant="quiet" size="sm">
                              <LayoutDashboard className="h-4 w-4" aria-hidden />
                              {t('org.dashboard')}
                            </Button>
                          </Link>
                          <Link to={`/organizer/events/${event.id}`}>
                            <Button variant="quiet" size="sm">
                              <Pencil className="h-4 w-4" aria-hidden />
                              {t('org.editEvent')}
                            </Button>
                          </Link>
                          {event.status === 'DRAFT' && (
                            <Button
                              size="sm"
                              loading={publish.isPending && publish.variables === event.id}
                              onClick={() => publish.mutate(event.id)}
                            >
                              {t('org.publish')}
                            </Button>
                          )}
                          {(event.status === 'PUBLISHED' || event.status === 'PENDING_APPROVAL') && (
                            <Link to={`/organizer/events/${event.id}/attendees`}>
                              <Button variant="quiet" size="sm">
                                <Users className="h-4 w-4" aria-hidden />
                                {t('org.attendees')}
                              </Button>
                            </Link>
                          )}
                          {event.status === 'DRAFT' && (
                            <Button variant="quiet" size="sm" onClick={() => setDeleteTarget(event)}>
                              <Trash2 className="h-4 w-4 text-invalid" aria-hidden />
                            </Button>
                          )}
                          {event.status !== 'CANCELLED' && event.status !== 'COMPLETED' && (
                            <Button variant="quiet" size="sm" onClick={() => setCancelTarget(event)}>
                              <XCircle className="h-4 w-4 text-invalid" aria-hidden />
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

          <div className="space-y-3 md:hidden">
            {filtered.map((event) => {
              const sold = event.stats?.sold ?? 0;
              return (
                <div key={event.id} className="rounded-ticket border border-mist bg-stub p-4">
                  <div className="flex gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[10px]">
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
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="nums">
                      {number(sold)} / {number(event.capacity)} {t('org.sold')}
                    </span>
                    <span className="nums font-semibold">{money(event.stats?.revenue ?? 0)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-mist pt-3">
                    <Link to={`/organizer/events/${event.id}/dashboard`}>
                      <Button variant="secondary" size="sm">
                        {t('org.dashboard')}
                      </Button>
                    </Link>
                    <Link to={`/organizer/events/${event.id}`}>
                      <Button variant="quiet" size="sm">
                        {t('org.editEvent')}
                      </Button>
                    </Link>
                    {event.status === 'DRAFT' && (
                      <Button size="sm" onClick={() => publish.mutate(event.id)}>
                        {t('org.publish')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={t('org.cancelTitle')}
        description={t('org.cancelBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={cancel.isPending}
              onClick={() => cancelTarget && cancel.mutate(cancelTarget.id)}
            >
              {t('org.cancelConfirm')}
            </Button>
          </>
        }
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t('org.deleteTitle')}
        description={t('org.deleteBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      />
    </div>
  );
}
