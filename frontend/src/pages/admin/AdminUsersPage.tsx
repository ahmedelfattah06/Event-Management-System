import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { BadgeCheck, Power, PowerOff, Search, ShieldCheck, Users } from 'lucide-react';
import { adminApi, describeError } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import type { AdminUser, Role } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui/Feedback';

const ROLES: Role[] = ['ATTENDEE', 'ORGANIZER', 'STAFF', 'ADMIN'];

export function AdminUsersPage() {
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const { date } = useFormatters();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [role, setRole] = useState<'ALL' | Role>('ALL');
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUser | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['admin-users', debounced, role],
    queryFn: () => adminApi.users({ search: debounced || undefined, role: role === 'ALL' ? undefined : role }),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      adminApi.updateUser(id, payload),
    onSuccess: () => {
      toast.success(t('admin.userUpdated'));
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-pending-organizers'] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const users = data ?? [];

  const approve = (target: AdminUser) => update.mutate({ id: target.id, payload: { isApproved: true } });
  const activate = (target: AdminUser) => update.mutate({ id: target.id, payload: { isActive: true } });
  const changeRole = (target: AdminUser, next: Role) =>
    update.mutate({ id: target.id, payload: { role: next } });

  const isSelf = (target: AdminUser) => target.id === me?.id;

  return (
    <div>
      <PageHeader
        title={t('admin.usersTitle')}
        subtitle={t('admin.usersHint')}
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refetch()} loading={isFetching}>
            {t('common.refresh')}
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-ticket border border-mist bg-stub p-3 sm:flex-row sm:items-end">
        <Field label={t('common.search')} htmlFor="userSearch" className="flex-1">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              id="userSearch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchUsers')}
              className="ps-9"
              autoComplete="off"
            />
          </div>
        </Field>
        <Field label={t('admin.role')} htmlFor="roleFilter" className="sm:w-48">
          <Select id="roleFilter" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            <option value="ALL">{t('common.all')}</option>
            {ROLES.map((item) => (
              <option key={item} value={item}>
                {t(`roles.${item.toLowerCase()}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-control" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={t('errors.generic')} onRetry={() => void refetch()} />
      ) : users.length === 0 ? (
        <EmptyState title={t('admin.noUsers')} icon={<Users className="h-5 w-5" />} />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-ticket border border-mist bg-stub md:block">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('admin.role')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('admin.registered')}</th>
                  <th className="text-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((row) => {
                  const self = isSelf(row);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-paper">
                            {row.name.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-semibold">
                              <span className="truncate">{row.name}</span>
                              {self && <Chip tone="ultra">{t('admin.you')}</Chip>}
                            </p>
                            <p className="truncate text-xs muted">{row.email}</p>
                            {row.organizationName && (
                              <p className="truncate text-[11px] muted">{row.organizationName}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <Select
                          aria-label={t('admin.changeRole')}
                          value={row.role}
                          disabled={self || (update.isPending && update.variables?.id === row.id)}
                          onChange={(e) => changeRole(row, e.target.value as Role)}
                          className="min-w-[130px]"
                        >
                          {ROLES.map((item) => (
                            <option key={item} value={item}>
                              {t(`roles.${item.toLowerCase()}`)}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <Chip tone={row.isActive ? 'granted' : 'invalid'}>
                            {row.isActive ? t('admin.active') : t('admin.inactive')}
                          </Chip>
                          {row.role === 'ORGANIZER' && (
                            <Chip tone={row.isApproved ? 'ultra' : 'marigold'}>
                              {row.isApproved ? t('admin.approvedBadge') : t('admin.pendingBadge')}
                            </Chip>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs muted">
                        {row.createdAt ? date(row.createdAt) : '—'}
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1">
                          {row.role === 'ORGANIZER' && !row.isApproved && (
                            <Button
                              size="sm"
                              loading={update.isPending && update.variables?.id === row.id}
                              onClick={() => approve(row)}
                            >
                              <BadgeCheck className="h-4 w-4" aria-hidden />
                              {t('admin.approve')}
                            </Button>
                          )}
                          {row.isActive ? (
                            <Button
                              variant="quiet"
                              size="sm"
                              disabled={self}
                              title={self ? t('admin.selfLocked') : undefined}
                              onClick={() => setDeactivateTarget(row)}
                            >
                              <PowerOff className="h-4 w-4 text-invalid" aria-hidden />
                              {t('admin.deactivate')}
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => activate(row)}
                              loading={update.isPending && update.variables?.id === row.id}
                            >
                              <Power className="h-4 w-4" aria-hidden />
                              {t('admin.activate')}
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
            {users.map((row) => {
              const self = isSelf(row);
              return (
                <li key={row.id} className="rounded-ticket border border-mist bg-stub p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-bold">
                        <span className="truncate">{row.name}</span>
                        {self && <Chip tone="ultra">{t('admin.you')}</Chip>}
                      </p>
                      <p className="truncate text-xs muted">{row.email}</p>
                    </div>
                    <Chip tone={row.isActive ? 'granted' : 'invalid'}>
                      {row.isActive ? t('admin.active') : t('admin.inactive')}
                    </Chip>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Select
                      aria-label={t('admin.changeRole')}
                      value={row.role}
                      disabled={self}
                      onChange={(e) => changeRole(row, e.target.value as Role)}
                      className="min-h-[40px] w-36"
                    >
                      {ROLES.map((item) => (
                        <option key={item} value={item}>
                          {t(`roles.${item.toLowerCase()}`)}
                        </option>
                      ))}
                    </Select>
                    {row.role === 'ORGANIZER' && !row.isApproved && (
                      <Button size="sm" onClick={() => approve(row)}>
                        <BadgeCheck className="h-4 w-4" aria-hidden />
                        {t('admin.approve')}
                      </Button>
                    )}
                    {row.isActive ? (
                      <Button
                        variant="quiet"
                        size="sm"
                        disabled={self}
                        onClick={() => setDeactivateTarget(row)}
                      >
                        {t('admin.deactivate')}
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" onClick={() => activate(row)}>
                        {t('admin.activate')}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="mt-4 flex items-center gap-1.5 text-xs muted">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {t('admin.selfLocked')}
          </p>
        </>
      )}

      <Dialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        title={t('admin.confirmDeactivate')}
        description={deactivateTarget?.email}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeactivateTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={update.isPending}
              onClick={() => {
                if (!deactivateTarget) return;
                update.mutate(
                  { id: deactivateTarget.id, payload: { isActive: false } },
                  { onSuccess: () => setDeactivateTarget(null) },
                );
              }}
            >
              {t('admin.deactivate')}
            </Button>
          </>
        }
      />
    </div>
  );
}
