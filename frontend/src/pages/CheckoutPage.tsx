import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Lock,
  MapPin,
  Timer,
  Ticket as TicketIcon,
} from 'lucide-react';
import { bookingsApi, describeError, paymentsApi } from '../lib/api';
import { clockFromMs, useFormatters } from '../lib/format';
import { useCountdown } from '../hooks/useCountdown';
import { useAuth } from '../context/AuthContext';
import { TicketShape } from '../components/ui/TicketShape';
import { Button } from '../components/ui/Button';
import { Field, Input } from '../components/ui/Input';
import { Chip } from '../components/ui/Chip';
import { ErrorState, PageLoader } from '../components/ui/Feedback';

export function CheckoutPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { money, dateTime } = useFormatters();
  const [failure, setFailure] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  const { data: booking, isLoading, isError, refetch } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => bookingsApi.get(id),
    enabled: Boolean(id),
    retry: false,
    refetchOnMount: 'always',
  });

  const { remaining, expired } = useCountdown(booking?.expiresAt);

  useEffect(() => {
    if (booking?.status === 'CONFIRMED') {
      navigate(`/bookings/${booking.id}/confirmed`, { replace: true });
    }
  }, [booking, navigate]);

  const schema = z.object({
    cardNumber: z
      .string()
      .transform((value) => value.replace(/\s+/g, ''))
      .refine((value) => /^\d{16}$/.test(value), t('checkout.cardInvalid')),
    expiry: z
      .string()
      .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, t('checkout.expiryInvalid')),
    cvc: z.string().regex(/^\d{3,4}$/, t('checkout.cvcInvalid')),
    name: z.string().trim().min(2, t('common.required')).max(80),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      cardNumber: '',
      expiry: '',
      cvc: '',
      name: user?.name ?? '',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: Values) =>
      paymentsApi.checkout(booking!.id, {
        cardNumber: values.cardNumber,
        expiry: values.expiry,
        cvc: values.cvc,
        name: values.name,
      }),
    onSuccess: (result) => {
      toast.success(t('checkout.successTitle'));
      navigate(`/bookings/${result.booking.id}/confirmed`, { replace: true });
    },
    onError: (err) => {
      const message = describeError(err, t);
      setFailure(message);
      const code = (err as { response?: { data?: { error?: { code?: string } } } }).response?.data
        ?.error?.code;
      if (code === 'CARD_DECLINED') {
        setDeclined(true);
        toast.error(t('checkout.declined'));
        return;
      }
      if (code === 'BOOKING_EXPIRED') {
        void refetch();
      }
      toast.error(message);
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFailure(null);
    setDeclined(false);
    mutation.mutate(values);
  });

  if (isLoading) return <PageLoader />;
  if (isError || !booking) {
    return (
      <div className="page py-12">
        <ErrorState message={t('booking.notFound')} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (booking.status === 'EXPIRED' || (booking.status === 'PENDING' && expired)) {
    return (
      <div className="page py-12">
        <div className="mx-auto max-w-lg rounded-ticket border border-mist bg-stub p-8 text-center">
          <Timer className="mx-auto h-8 w-8 text-used" aria-hidden />
          <h1 className="mt-4 text-2xl font-bold">{t('checkout.holdExpired')}</h1>
          <p className="mt-2 text-sm muted">{t('checkout.holdExpiredHint')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to={`/events/${booking.eventId}`}>
              <Button>{t('checkout.backToEvent')}</Button>
            </Link>
            <Link to="/tickets">
              <Button variant="secondary">{t('checkout.backToTickets')}</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const count = booking.items.reduce((sum, item) => sum + item.quantity, 0);
  const isFree = booking.totalAmount === 0;
  const urgent = remaining < 2 * 60 * 1000;

  return (
    <div className="page py-6 lg:py-10">
      <Link
        to={`/events/${booking.eventId}`}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ultra hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
        {t('checkout.backToEvent')}
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{t('checkout.title')}</h1>
          <p className="mt-2 text-sm muted">{t('checkout.subtitle')}</p>
        </div>
        <div
          className={`inline-flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-semibold ${
            urgent ? 'border-invalid text-invalid' : 'border-mist bg-stub text-ink'
          }`}
          role="timer"
          aria-live="off"
        >
          <Timer className="h-4 w-4" aria-hidden />
          <span className="nums tabular-nums">{clockFromMs(remaining)}</span>
          <span className="text-xs font-normal muted">{t('checkout.holdLabel')}</span>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <section className="rounded-ticket border border-mist bg-stub p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <CreditCard className="h-5 w-5 text-ultra" aria-hidden />
            {t('checkout.cardDetails')}
          </h2>

          {declined && (
            <p className="mt-4 rounded-control bg-surface px-3 py-2 text-sm text-invalid" role="alert">
              {t('checkout.declined')}
            </p>
          )}
          {failure && !declined && (
            <p className="mt-4 rounded-control bg-surface px-3 py-2 text-sm text-invalid" role="alert">
              {failure}
            </p>
          )}

          <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
            <Field
              label={t('checkout.cardNumber')}
              htmlFor="cardNumber"
              error={errors.cardNumber?.message}
              required
            >
              <div className="relative">
                <CreditCard
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <Input
                  id="cardNumber"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  className="nums ps-9 tracking-wider"
                  placeholder="4242 4242 4242 4242"
                  {...register('cardNumber', {
                    onChange: (e) => {
                      const digits = String(e.target.value).replace(/\D/g, '').slice(0, 16);
                      setValue('cardNumber', digits.replace(/(.{4})/g, '$1 ').trim(), {
                        shouldValidate: false,
                      });
                    },
                  })}
                  aria-invalid={Boolean(errors.cardNumber)}
                />
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label={t('checkout.expiry')} htmlFor="expiry" error={errors.expiry?.message} required>
                <Input
                  id="expiry"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  placeholder="09/28"
                  className="nums"
                  {...register('expiry', {
                    onChange: (e) => {
                      const digits = String(e.target.value).replace(/\D/g, '').slice(0, 4);
                      setValue(
                        'expiry',
                        digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits,
                        { shouldValidate: false },
                      );
                    },
                  })}
                  aria-invalid={Boolean(errors.expiry)}
                />
              </Field>
              <Field label={t('checkout.cvc')} htmlFor="cvc" error={errors.cvc?.message} required>
                <Input
                  id="cvc"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  placeholder="123"
                  maxLength={4}
                  className="nums"
                  {...register('cvc')}
                  aria-invalid={Boolean(errors.cvc)}
                />
              </Field>
            </div>

            <Field
              label={t('checkout.nameOnCard')}
              htmlFor="name"
              error={errors.name?.message}
              required
            >
              <Input id="name" autoComplete="cc-name" {...register('name')} aria-invalid={Boolean(errors.name)} />
            </Field>

            <Button type="submit" size="lg" fullWidth loading={isSubmitting || mutation.isPending}>
              {mutation.isPending
                ? t('checkout.paying')
                : isFree
                  ? t('checkout.confirmFree')
                  : t('checkout.pay', { amount: money(booking.totalAmount) })}
            </Button>

            <p className="flex items-start gap-1.5 text-xs muted">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {t('checkout.secure')}
            </p>
            <p className="rounded-control bg-surface px-3 py-2 text-xs muted">{t('checkout.testHint')}</p>
          </form>
        </section>

        <aside className="lg:sticky lg:top-24">
          <TicketShape perforation="calc(100% - 118px)">
            <div className="p-5 pb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wide muted">
                {t('checkout.orderSummary')}
              </h2>
              <div className="mt-4 flex gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[10px]">
                  {booking.event.imageUrl ? (
                    <img src={booking.event.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="cover-fallback h-full w-full" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-bold leading-snug">{booking.event.title}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs muted">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {dateTime(booking.event.startAt)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs muted">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="line-clamp-1">{booking.event.location}</span>
                  </p>
                </div>
              </div>

              <div className="mt-4 divide-y divide-mist border-t border-mist">
                {booking.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{item.ticketType.name}</p>
                      <p className="text-xs muted">
                        {item.quantity} × {money(item.unitPrice)}
                      </p>
                    </div>
                    <p className="nums font-semibold">{money(item.unitPrice * item.quantity)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 px-5 pb-5 pt-4" style={{ minHeight: 118 }}>
              <div className="flex items-center justify-between text-sm">
                <span className="muted">
                  {t('common.quantity')} · {count}
                </span>
                <Chip tone="neutral">
                  <TicketIcon className="h-3 w-3" aria-hidden />
                  {t('common.total')}
                </Chip>
              </div>
              <div className="flex items-end justify-between">
                <span className="text-sm font-medium muted">{t('common.total')}</span>
                <span className="nums text-2xl font-extrabold">
                  {isFree ? t('common.free') : money(booking.totalAmount)}
                </span>
              </div>
              <p className="text-[11px] muted">{t('checkout.tearHint')}</p>
            </div>
          </TicketShape>
        </aside>
      </div>
    </div>
  );
}
