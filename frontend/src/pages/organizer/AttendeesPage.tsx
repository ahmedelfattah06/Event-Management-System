import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  QrCode,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { checkinApi, describeError, eventsApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { CheckinResult } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Chip, TicketStatusChip } from '../../components/ui/Chip';
import { Field, Input, Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, PageHeader, PageLoader, Skeleton } from '../../components/ui/Feedback';

const ticketStatusKey: Record<string, string> = {
  VALID: 'tickets.valid',
  USED: 'tickets.used',
  CANCELLED: 'tickets.cancelled',
};

const LIMIT = 20;

export function AttendeesPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { dateTime, time, number } = useFormatters();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<'ALL' | 'VALID' | 'USED' | 'CANCELLED'>('ALL');
  const [page, setPage] = useState(1);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced, status]);

  const eventQuery = useQuery({
    queryKey: ['managed-event', id],
    queryFn: () => eventsApi.managed(id),
    enabled: Boolean(id),
  });

  const listQuery = useQuery({
    queryKey: ['attendees', id, debounced, status, page],
    queryFn: () => eventsApi.attendees(id, { search: debounced || undefined, status, page, limit: LIMIT }),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });

  const manual = useMutation({
    mutationFn: (value: string) => checkinApi.manual({ ticketCode: value, eventId: id }),
    onSuccess: (result: CheckinResult) => {
      if (result.code === 'GRANTED') {
        toast.success(t('org.checkInSuccess', { name: result.holderName ?? '' }));
        setCode('');
        setCodeError(null);
        void queryClient.invalidateQueries({ queryKey: ['attendees', id] });
        void queryClient.invalidateQueries({ queryKey: ['event-dashboard', id] });
        return;
      }
      const key =
        result.code === 'ALREADY_USED'
          ? 'org.alreadyUsed'
          : result.code === 'WRONG_EVENT'
            ? 'org.wrongEvent'
            : result.code === 'CANCELLED'
              ? 'org.cancelledTicket'
              : result.code === 'EVENT_NOT_ACTIVE'
                ? 'org.eventNotActive'
                : 'org.invalidTicket';
      setCodeError(t(key));
      toast.error(t(key));
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const exportCsv = async () => {
    try {
      const name = eventQuery.data?.title ?? 'event';
      await eventsApi.exportCsv(id, `${name.replace(/\s+/g, '-')}-attendees.csv`);
      toast.success(t('org.exportCsv'));
    } catch (err) {
      toast.error(describeError(err, t));
    }
  };

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) {
      setCodeError(t('common.required'));
      return;
    }
    setCodeError(null);
    manual.mutate(value);
  };

  const data = listQuery.data;
  const items = data?.items ?? [];

  return (
    <div>
      <PageHeader
        backTo="/organizer/events"
        backLabel={t('wizard.backToEvents')}
        title={eventQuery.data?.title ?? t('org.attendeesTitle')}
        subtitle={t('org.attendeesSubtitle')}
        actions={
          <>
            <Link to={`/organizer/events/${id}/dashboard`}>
              <Button variant="secondary" size="sm">
                {t('org.viewDashboard')}
              </Button>
            </Link>
            <Button variant="quiet" size="sm" onClick={() => void listQuery.refetch()} loading={listQuery.isFetching}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t('common.refresh')}
            </Button>
            <Button size="sm" onClick={() => void exportCsv()}>
              <Download className="h-4 w-4" aria-hidden />
              {t('org.exportCsv')}
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 rounded-ticket border border-mist bg-stub p-3 sm:flex-row sm:items-end">
            <Field label={t('common.search')} htmlFor="attendeeSearch" className="flex-1">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <Input
                  id="attendeeSearch"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('org.searchAttendees')}
                  className="ps-9"
                  autoComplete="off"
                />
              </div>
            </Field>
            <Field label={t('org.filterStatus')} htmlFor="attendeeStatus" className="sm:w-44">
              <Select
                id="attendeeStatus"
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
              >
                <option value="ALL">{t('org.allStatuses')}</option>
                <option value="VALID">{t('tickets.valid')}</option>
                <option value="USED">{t('tickets.used')}</option>
                <option value="CANCELLED">{t('tickets.cancelled')}</option>
              </Select>
            </Field>
          </div>

          {listQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-control" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <ErrorState message={t('org.loadingError')} onRetry={() => void listQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t('org.noAttendees')}
              description={t('org.attendeesSubtitle')}
              icon={<UserCheck className="h-5 w-5" />}
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-ticket border border-mist bg-stub md:block">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>{t('org.holder')}</th>
                      <th>{t('org.ticket')}</th>
                      <th>{t('org.type')}</th>
                      <th>{t('common.status')}</th>
                      <th>{t('org.issued')}</th>
                      <th>{t('org.checkInTime')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((ticket) => (
                      <tr key={ticket.id}>
                        <td>
                          <p className="font-semibold">{ticket.holderName}</p>
                          <p className="text-xs muted">{ticket.booking.user?.email ?? '—'}</p>
                        </td>
                        <td className="nums text-xs">{ticket.ticketCode}</td>
                        <td className="text-xs">{ticket.ticketType.name}</td>
                        <td>
                          <TicketStatusChip
                            status={ticket.status}
                            label={t(ticketStatusKey[ticket.status] ?? 'tickets.valid')}
                          />
                        </td>
                        <td className="whitespace-nowrap text-xs muted">{dateTime(ticket.issuedAt)}</td>
                        <td className="whitespace-nowrap text-xs">
                          {ticket.attendance ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="nums font-medium">{time(ticket.attendance.checkInTime)}</span>
                              <Chip tone={ticket.attendance.method === 'QR' ? 'granted' : 'neutral'}>
                                {ticket.attendance.method}
                              </Chip>
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-2 md:hidden">
                {items.map((ticket) => (
                  <li key={ticket.id} className="rounded-ticket border border-mist bg-stub p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{ticket.holderName}</p>
                        <p className="truncate text-xs muted">{ticket.booking.user?.email ?? '—'}</p>
                      </div>
                      <TicketStatusChip
                        status={ticket.status}
                        label={t(ticketStatusKey[ticket.status] ?? 'tickets.valid')}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs muted">
                      <span className="nums">{ticket.ticketCode}</span>
                      <span>{ticket.ticketType.name}</span>
                      {ticket.attendance && (
                        <span className="font-medium text-used">
                          {t('tickets.checkedInAt', { time: time(ticket.attendance.checkInTime) })}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs muted">
                  {t('common.results', { count: data?.total ?? 0 })}
                  {data && data.totalPages > 1 ? ` · ${t('common.page', { page: data.page, total: data.totalPages })}` : ''}
                </p>
                {data && data.totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
                      {t('common.previous')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page >= data.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {t('common.next')}
                      <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <aside className="lg:sticky lg:top-24">
          <section className="rounded-ticket border border-mist bg-stub p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <QrCode className="h-4 w-4 text-ultra" aria-hidden />
              {t('org.manualCheckIn')}
            </h2>
            <p className="mt-1 text-xs muted">{t('org.manualHint')}</p>

            <form onSubmit={submitManual} noValidate className="mt-4 space-y-3">
              <Field label={t('org.code')} htmlFor="manualCode" error={codeError ?? undefined}>
                <Input
                  id="manualCode"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setCodeError(null);
                  }}
                  placeholder="EMS-XXXXXXXX"
                  className="nums uppercase"
                  autoComplete="off"
                  autoCapitalize="characters"
                />
              </Field>
              <Button type="submit" fullWidth loading={manual.isPending}>
                <UserCheck className="h-4 w-4" aria-hidden />
                {t('org.checkIn')}
              </Button>
            </form>

            <p className="mt-4 rounded-control bg-surface px-3 py-2 text-[11px] muted">
              {t('org.manualHint')}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
