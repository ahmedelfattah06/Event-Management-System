import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { notificationsApi } from '../lib/api';
import { useFormatters } from '../lib/format';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { EmptyState, ErrorState, PageHeader, PageLoader } from '../components/ui/Feedback';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { relative } = useFormatters();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  const readOne = useMutation({
    mutationFn: (id: string) => notificationsApi.read(id),
    onSuccess: () => void invalidate(),
  });

  const readAll = useMutation({
    mutationFn: notificationsApi.readAll,
    onSuccess: () => {
      toast.success(t('notifications.markedAll'));
      void invalidate();
    },
  });

  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;

  return (
    <div className="page py-8 lg:py-12">
      <PageHeader
        title={t('notifications.title')}
        subtitle={t('notifications.subtitle')}
        actions={
          <>
            {unread > 0 && <Chip tone="marigold">{t('notifications.unread', { count: unread })}</Chip>}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => readAll.mutate()}
              disabled={unread === 0 || readAll.isPending}
            >
              <CheckCheck className="h-4 w-4" aria-hidden />
              {t('notifications.markAll')}
            </Button>
          </>
        }
      />

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('notifications.empty')}
          description={t('notifications.emptyHint')}
          icon={<Bell className="h-5 w-5" />}
          action={
            <Link to="/events">
              <Button variant="secondary">{t('nav.browse')}</Button>
            </Link>
          }
        />
      ) : (
        <ul className="mx-auto max-w-3xl divide-y divide-mist overflow-hidden rounded-ticket border border-mist bg-stub">
          {items.map((item) => {
            const content = (
              <>
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    item.isRead ? 'bg-transparent' : 'bg-ultra'
                  }`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`text-sm ${item.isRead ? 'font-medium' : 'font-bold'}`}>
                      {item.message}
                    </p>
                    <span className="shrink-0 text-xs muted">{relative(item.sentAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {item.type.replace(/_/g, ' ').toLowerCase()}
                  </p>
                </div>
                {item.link && <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted rtl:rotate-180" aria-hidden />}
              </>
            );

            return (
              <li key={item.id}>
                {item.link ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.isRead) readOne.mutate(item.id);
                      navigate(item.link!);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-4 text-start hover:bg-surface"
                  >
                    {content}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.isRead) readOne.mutate(item.id);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-4 text-start hover:bg-surface"
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
