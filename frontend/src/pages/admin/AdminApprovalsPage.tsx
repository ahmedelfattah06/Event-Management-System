import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  Ticket as TicketIcon,
  Users,
} from 'lucide-react';
import { adminApi, describeError } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { AdminEvent, AdminUser } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

export function AdminApprovalsPage() {
  const { t } = useTranslation();
  const { date, dateTime, number } = useFormatters();
  const queryClient = useQueryClient();

  const organizersQuery = useQuery({
    queryKey: ['admin-pending-organizers'],
    queryFn: adminApi.pendingOrganizers,
  });
  const eventsQuery = useQuery({
    queryKey: ['admin-events', 'PENDING_APPROVAL', ''],
    queryFn: () => adminApi.events({ status: 'PENDING_APPROVAL' }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-pending-organizers'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-events'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
  };

  const approveOrganizer = useMutation({
    mutationFn: (organizer: AdminUser) =>
      adminApi.updateUser(organizer.id, { isApproved: true }),
    onSuccess: () => {
      toast.success(t('admin.approved'));
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const approveEvent = useMutation({
    mutationFn: (event: AdminEvent) => adminApi.approve(event.id),
    onSuccess: () => {
      toast.success(t('admin.eventApproved'));
      invalidate();
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const organizers = organizersQuery.data ?? [];
  const events = eventsQuery.data ?? [];
  const loading = organizersQuery.isLoading || eventsQuery.isLoading;
  const error = organizersQuery.isError || eventsQuery.isError;
  const total = organizers.length + events.length;

  return (
    <div>
      <PageHeader
        title={t('admin.approvalsTitle')}
        subtitle={t('admin.approvalsHint')}
        actions={
          <>
            {total > 0 && <Chip tone="marigold">{t('admin.waitingCount', { count: total })}</Chip>}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void organizersQuery.refetch();
                void eventsQuery.refetch();
              }}
              loading={organizersQuery.isFetching || eventsQuery.isFetching}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t('common.refresh')}
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-ticket" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={t('errors.generic')}
          onRetry={() => {
            void organizersQuery.refetch();
            void eventsQuery.refetch();
          }}
        />
      ) : total === 0 ? (
        <EmptyState
          title={t('admin.noPending')}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-7">
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Users className="h-4 w-4 text-ultra" aria-hidden />
                {t('admin.organizersQueue')}
              </h2>
              <Chip tone="neutral">{number(organizers.length)}</Chip>
            </div>

            {organizers.length === 0 ? (
              <p className="rounded-ticket border border-dashed border-mist p-5 text-sm muted">
                {t('admin.noPending')}
              </p>
            ) : (
              <ul className="space-y-3">
                {organizers.map((organizer) => (
                  <li
                    key={organizer.id}
                    className="flex flex-col gap-3 rounded-ticket border border-mist bg-stub p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper">
                        {organizer.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                          {organizer.name}
                          <Chip tone="marigold">{t('admin.organizerAccount')}</Chip>
                        </p>
                        <p className="truncate text-xs muted">{organizer.email}</p>
                        <p className="mt-0.5 text-xs muted">
                          {organizer.organizationName || t('admin.organizer')}
                          {organizer.phone ? ` · ${organizer.phone}` : ''}
                        </p>
                        <p className="mt-1 text-[11px] muted">
                          {t('admin.registered')} {organizer.createdAt ? date(organizer.createdAt) : '—'}
                          {organizer._count?.events
                            ? ` · ${t('admin.eventCount', { count: organizer._count.events })}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <Button
                      onClick={() => approveOrganizer.mutate(organizer)}
                      loading={approveOrganizer.isPending && approveOrganizer.variables?.id === organizer.id}
                    >
                      <BadgeCheck className="h-4 w-4" aria-hidden />
                      {t('admin.approve')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <CalendarDays className="h-4 w-4 text-ultra" aria-hidden />
                {t('admin.eventsQueue')}
              </h2>
              <Chip tone="neutral">{number(events.length)}</Chip>
            </div>

            {events.length === 0 ? (
              <p className="rounded-ticket border border-dashed border-mist p-5 text-sm muted">
                {t('admin.noPending')}
              </p>
            ) : (
              <ul className="space-y-3">
                {events.map((event) => {
                  const sold = event.ticketsSold ?? event.stats?.sold ?? 0;
                  return (
                    <li
                      key={event.id}
                      className="rounded-ticket border border-mist bg-stub p-4"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-[10px]">
                          {event.imageUrl ? (
                            <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="cover-fallback h-full w-full" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold">{event.title}</h3>
                            <Chip tone="marigold">{t('org.statusPending')}</Chip>
                          </div>
                          <p className="mt-1 text-xs muted">
                            {event.organizer?.organizationName || event.organizer?.name}
                            {event.organizer?.email ? ` · ${event.organizer.email}` : ''}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs muted">
                            <span className="flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                              {dateTime(event.startAt)}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" aria-hidden />
                              <span className="line-clamp-1">{event.location}</span>
                            </span>
                            <span className="flex items-center gap-1">
                              <TicketIcon className="h-3.5 w-3.5" aria-hidden />
                              {number(sold)} / {number(event.capacity)} {t('admin.sold').toLowerCase()}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {event.ticketTypes.map((type) => (
                              <Chip key={type.id} tone="neutral">
                                {type.name} · {number(type.quantity)}
                              </Chip>
                            ))}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Link to={`/events/${event.id}`}>
                            <Button variant="secondary" size="sm">
                              <ExternalLink className="h-4 w-4" aria-hidden />
                              {t('wizard.viewPublic')}
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            onClick={() => approveEvent.mutate(event)}
                            loading={
                              approveEvent.isPending && approveEvent.variables?.id === event.id
                            }
                          >
                            <BadgeCheck className="h-4 w-4" aria-hidden />
                            {t('admin.approveEvent')}
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
