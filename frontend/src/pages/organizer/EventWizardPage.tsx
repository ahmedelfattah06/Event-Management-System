import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { describeError, eventsApi } from '../../lib/api';
import { useFormatters } from '../../lib/format';
import type { Event, TicketType } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Input';
import { Chip, EventStatusChip } from '../../components/ui/Chip';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState, PageLoader } from '../../components/ui/Feedback';

const CATEGORIES = ['conference', 'workshop', 'concert', 'sports', 'exhibition'] as const;

const pad = (value: number) => String(value).padStart(2, '0');

function toLocalInput(value: string | Date) {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultStart() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(20, 0, 0, 0);
  return toLocalInput(d);
}

function defaultEnd(start: string) {
  const d = new Date(start);
  d.setHours(d.getHours() + 3);
  return toLocalInput(d);
}

const statusLabel: Record<string, string> = {
  DRAFT: 'org.statusDraft',
  PENDING_APPROVAL: 'org.statusPending',
  PUBLISHED: 'org.statusPublished',
  CANCELLED: 'org.statusCancelled',
  COMPLETED: 'org.statusCompleted',
};

export function EventWizardPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { money, dateTime, number } = useFormatters();

  const [eventId, setEventId] = useState<string | null>(id ?? null);
  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<TicketType | null>(null);
  const [deleteTypeTarget, setDeleteTypeTarget] = useState<TicketType | null>(null);

  const eventQuery = useQuery({
    queryKey: ['managed-event', eventId],
    queryFn: () => eventsApi.managed(eventId!),
    enabled: Boolean(eventId),
    retry: false,
  });
  const event = eventQuery.data;

  const staffQuery = useQuery({
    queryKey: ['event-staff', eventId],
    queryFn: () => eventsApi.staff(eventId!),
    enabled: Boolean(eventId) && step >= 2,
  });
  const staff = staffQuery.data ?? [];

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  /* ----------------------------- details form ---------------------------- */
  const detailsSchema = z.object({
    title: z.string().trim().min(3, t('common.required')).max(160),
    description: z.string().trim().min(10, t('common.required')).max(8000),
    category: z.enum(CATEGORIES),
    location: z.string().trim().min(3, t('common.required')).max(200),
    startAt: z.string().min(1, t('common.required')),
    endAt: z.string().min(1, t('common.required')),
    capacity: z.number().int().min(1, t('common.required')).max(200000),
    refundable: z.boolean(),
    refundDeadlineHours: z.number().int().min(0).max(720),
  });
  type DetailsValues = z.infer<typeof detailsSchema>;

  const details = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      title: '',
      description: '',
      category: 'conference',
      location: '',
      startAt: defaultStart(),
      endAt: defaultEnd(defaultStart()),
      capacity: 100,
      refundable: true,
      refundDeadlineHours: 24,
    },
  });

  useEffect(() => {
    if (!event) return;
    details.reset({
      title: event.title,
      description: event.description,
      category: event.category as DetailsValues['category'],
      location: event.location,
      startAt: toLocalInput(event.startAt),
      endAt: toLocalInput(event.endAt),
      capacity: event.capacity,
      refundable: event.refundable,
      refundDeadlineHours: event.refundDeadlineHours,
    });
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistDetails = async (values: DetailsValues) => {
    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category,
      location: values.location.trim(),
      startAt: new Date(values.startAt).toISOString(),
      endAt: new Date(values.endAt).toISOString(),
      capacity: values.capacity,
      refundable: values.refundable,
      refundDeadlineHours: values.refundDeadlineHours,
    };
    let saved: Event;
    if (eventId) {
      saved = await eventsApi.update(eventId, payload);
    } else {
      saved = await eventsApi.create(payload);
      setEventId(saved.id);
      navigate(`/organizer/events/${saved.id}`, { replace: true });
    }
    if (imageFile) {
      await eventsApi.uploadImage(saved.id, imageFile);
      setImageFile(null);
    }
    await queryClient.invalidateQueries({ queryKey: ['managed-event', saved.id] });
    await queryClient.invalidateQueries({ queryKey: ['organizer-events'] });
    await queryClient.invalidateQueries({ queryKey: ['organizer-overview'] });
    return saved;
  };

  const save = async (values: DetailsValues, advance: boolean) => {
    setSaving(true);
    setServerError(null);
    try {
      await persistDetails(values);
      toast.success(eventId ? t('wizard.eventUpdated') : t('wizard.eventCreated'));
      if (advance) setStep(1);
    } catch (err) {
      setServerError(describeError(err, t));
    } finally {
      setSaving(false);
    }
  };

  const submitContinue = details.handleSubmit((values) => save(values, true));
  const submitDraft = details.handleSubmit((values) => save(values, false));

  /* ------------------------------ ticket form ---------------------------- */
  const ticketSchema = z
    .object({
      name: z.string().trim().min(1, t('common.required')).max(60),
      price: z.number().min(0).max(1000000),
      quantity: z.number().int().min(1).max(200000),
      saleStart: z.string().min(1, t('common.required')),
      saleEnd: z.string().min(1, t('common.required')),
      maxPerOrder: z.number().int().min(1).max(20),
    })
    .superRefine((values, ctx) => {
      if (values.saleStart >= values.saleEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['saleEnd'],
          message: t('wizard.capacityWarning'),
        });
      }
    });
  type TicketValues = z.infer<typeof ticketSchema>;

  const ticketDefaults = useMemo<TicketValues>(
    () => ({
      name: '',
      price: 0,
      quantity: 50,
      saleStart: toLocalInput(new Date()),
      saleEnd: toLocalInput(event?.startAt ?? defaultStart()),
      maxPerOrder: 6,
    }),
    [event?.startAt],
  );

  const ticketForm = useForm<TicketValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: ticketDefaults,
  });

  useEffect(() => {
    if (!editingType) ticketForm.reset(ticketDefaults);
  }, [ticketDefaults, editingType]); // eslint-disable-line react-hooks/exhaustive-deps

  const ticketMutation = useMutation({
    mutationFn: async (values: TicketValues) => {
      if (!eventId) throw new Error('missing event');
      const payload = {
        name: values.name.trim(),
        price: values.price,
        quantity: values.quantity,
        saleStart: new Date(values.saleStart).toISOString(),
        saleEnd: new Date(values.saleEnd).toISOString(),
        maxPerOrder: values.maxPerOrder,
      };
      return editingType
        ? eventsApi.updateTicketType(eventId, editingType.id, payload)
        : eventsApi.addTicketType(eventId, payload);
    },
    onSuccess: () => {
      toast.success(editingType ? t('wizard.typeUpdated') : t('wizard.typeAdded'));
      setEditingType(null);
      ticketForm.reset(ticketDefaults);
      void queryClient.invalidateQueries({ queryKey: ['managed-event', eventId] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const deleteType = useMutation({
    mutationFn: (type: TicketType) => eventsApi.deleteTicketType(eventId!, type.id),
    onSuccess: () => {
      toast.success(t('wizard.typeRemoved'));
      setDeleteTypeTarget(null);
      if (editingType) setEditingType(null);
      void queryClient.invalidateQueries({ queryKey: ['managed-event', eventId] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const startEditType = (type: TicketType) => {
    setEditingType(type);
    ticketForm.reset({
      name: type.name,
      price: type.price,
      quantity: type.quantity,
      saleStart: toLocalInput(type.saleStart),
      saleEnd: toLocalInput(type.saleEnd),
      maxPerOrder: type.maxPerOrder,
    });
  };

  /* ------------------------------- staff form ---------------------------- */
  const staffSchema = z.object({
    email: z.string().trim().email(t('errors.invalidEmail')),
  });

  const addStaff = useMutation({
    mutationFn: (email: string) => eventsApi.addStaff(eventId!, email),
    onSuccess: () => {
      toast.success(t('org.staffAdded'));
      setStaffEmail('');
      void queryClient.invalidateQueries({ queryKey: ['event-staff', eventId] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const removeStaff = useMutation({
    mutationFn: (userId: string) => eventsApi.removeStaff(eventId!, userId),
    onSuccess: () => {
      toast.success(t('org.staffRemoved'));
      void queryClient.invalidateQueries({ queryKey: ['event-staff', eventId] });
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  const submitStaff = (e: FormEvent) => {
    e.preventDefault();
    const parsed = staffSchema.safeParse({ email: staffEmail });
    if (!parsed.success) {
      setStaffError(parsed.error.issues[0]?.message ?? t('common.required'));
      return;
    }
    setStaffError(null);
    addStaff.mutate(parsed.data.email);
  };

  /* -------------------------------- publish ------------------------------ */
  const publish = useMutation({
    mutationFn: () => eventsApi.publish(eventId!),
    onSuccess: (result) => {
      toast.success(
        result.status === 'PENDING_APPROVAL' ? t('wizard.submittedApproval') : t('wizard.published'),
      );
      void queryClient.invalidateQueries({ queryKey: ['organizer-events'] });
      void queryClient.invalidateQueries({ queryKey: ['organizer-overview'] });
      navigate('/organizer/events');
    },
    onError: (err) => toast.error(describeError(err, t)),
  });

  /* -------------------------------- render ------------------------------- */
  if (eventId && eventQuery.isLoading) return <PageLoader label={t('wizard.loading')} />;
  if (eventId && eventQuery.isError) {
    return (
      <ErrorState
        title={t('event.notFound')}
        message={t('org.loadingError')}
        onRetry={() => void eventQuery.refetch()}
      />
    );
  }

  const steps = [
    { label: t('wizard.stepBasic') },
    { label: t('wizard.stepTickets') },
    { label: t('wizard.stepStaff') },
    { label: t('wizard.stepReview') },
  ];

  const totalTickets = event?.ticketTypes.reduce((sum, type) => sum + type.quantity, 0) ?? 0;
  const capacityWarning = Boolean(event && totalTickets > event.capacity);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/organizer/events"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ultra hover:underline"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
            {t('wizard.backToEvents')}
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {eventId ? t('wizard.editTitle') : t('wizard.newTitle')}
          </h1>
          <p className="mt-1 text-sm muted">{t('wizard.subtitle')}</p>
        </div>
        {event && (
          <EventStatusChip
            status={event.status}
            label={t(statusLabel[event.status] ?? 'common.status')}
          />
        )}
      </div>

      <ol className="mt-6 flex gap-1 overflow-x-auto pb-1" aria-label={t('wizard.subtitle')}>
        {steps.map((item, index) => {
          const active = step === index;
          const done = step > index;
          const reachable = index <= step;
          return (
            <li key={item.label} className="flex-1">
              <button
                type="button"
                disabled={!reachable}
                onClick={() => reachable && setStep(index)}
                aria-current={active ? 'step' : undefined}
                className={`flex w-full min-w-[96px] items-center gap-2 rounded-control border px-3 py-2 text-start text-xs font-semibold transition-colors ${
                  active
                    ? 'border-ultra bg-surface text-ultra'
                    : done
                      ? 'border-mist bg-stub text-ink'
                      : 'border-mist bg-stub text-muted'
                } disabled:cursor-not-allowed`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] ${
                    done ? 'bg-granted text-white' : active ? 'bg-ultra text-white' : 'bg-mist text-muted'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : index + 1}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {step === 0 && (
        <form onSubmit={submitContinue} noValidate className="mt-5 rounded-ticket border border-mist bg-stub p-5 sm:p-6">
          <h2 className="text-lg font-bold">{t('wizard.basicTitle')}</h2>
          <p className="mt-1 text-sm muted">{t('wizard.basicHint')}</p>

          <div className="mt-5 grid gap-4">
            <Field label={t('wizard.titleLabel')} htmlFor="title" error={details.formState.errors.title?.message} required>
              <Input id="title" {...details.register('title')} />
            </Field>

            <Field
              label={t('wizard.descriptionLabel')}
              htmlFor="description"
              error={details.formState.errors.description?.message}
              hint={t('wizard.descriptionHint')}
              required
            >
              <Textarea id="description" rows={6} {...details.register('description')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('wizard.categoryLabel')} htmlFor="category" required>
                <Select id="category" {...details.register('category')}>
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {t(`categories.${category}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('wizard.locationLabel')} htmlFor="location" error={details.formState.errors.location?.message} required>
                <Input id="location" {...details.register('location')} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('wizard.startLabel')} htmlFor="startAt" error={details.formState.errors.startAt?.message} required>
                <Input id="startAt" type="datetime-local" {...details.register('startAt')} />
              </Field>
              <Field label={t('wizard.endLabel')} htmlFor="endAt" error={details.formState.errors.endAt?.message} required>
                <Input id="endAt" type="datetime-local" {...details.register('endAt')} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('wizard.capacityLabel')}
                htmlFor="capacity"
                error={details.formState.errors.capacity?.message}
                hint={t('wizard.capacityHint')}
                required
              >
                <Input id="capacity" type="number" min={1} inputMode="numeric" {...details.register('capacity', { valueAsNumber: true })} />
              </Field>
              <Field
                label={t('wizard.refundDeadlineLabel')}
                htmlFor="refundDeadlineHours"
                error={details.formState.errors.refundDeadlineHours?.message}
              >
                <Input
                  id="refundDeadlineHours"
                  type="number"
                  min={0}
                  max={720}
                  inputMode="numeric"
                  {...details.register('refundDeadlineHours', { valueAsNumber: true })}
                />
              </Field>
            </div>

            <label className="flex items-start gap-2.5 rounded-control border border-mist p-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--ultra)]" {...details.register('refundable')} />
              <span>
                <span className="font-semibold">{t('wizard.refundableLabel')}</span>
                <span className="mt-0.5 block text-xs muted">
                  {t('event.refundPolicy', { hours: details.watch('refundDeadlineHours') || 0 })}
                </span>
              </span>
            </label>

            <div>
              <p className="field-label">{t('wizard.imageLabel')}</p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-24 w-40 overflow-hidden rounded-[10px] border border-mist bg-surface">
                  {imagePreview || event?.imageUrl ? (
                    <img
                      src={imagePreview ?? event?.imageUrl ?? ''}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="cover-fallback h-full w-full" />
                  )}
                </div>
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-control border border-mist bg-stub px-4 text-sm font-semibold hover:border-ultra">
                  <ImagePlus className="h-4 w-4" aria-hidden />
                  {t('wizard.uploadImage')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      if (file && file.size > 5 * 1024 * 1024) {
                        toast.error(t('wizard.imageHint'));
                        return;
                      }
                      setImageFile(file);
                    }}
                  />
                </label>
                <p className="text-xs muted">{t('wizard.imageHint')}</p>
              </div>
            </div>
          </div>

          {serverError && (
            <p role="alert" className="mt-4 rounded-control bg-surface px-3 py-2 text-sm text-invalid">
              {serverError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button type="submit" loading={saving}>
              {eventId ? t('wizard.saveAndContinue') : t('wizard.continueTickets')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
            <Button type="button" variant="secondary" loading={saving} onClick={submitDraft}>
              {t('wizard.saveDraft')}
            </Button>
          </div>
        </form>
      )}

      {step === 1 && (
        <section className="mt-5 space-y-5">
          <div className="rounded-ticket border border-mist bg-stub p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">{t('wizard.ticketsTitle')}</h2>
                <p className="mt-1 text-sm muted">{t('wizard.ticketsHint')}</p>
              </div>
              {event && (
                <Chip tone={capacityWarning ? 'invalid' : 'neutral'}>
                  {number(totalTickets)} / {number(event.capacity)} {t('org.capacity').toLowerCase()}
                </Chip>
              )}
            </div>

            {capacityWarning && (
              <p className="mt-3 rounded-control bg-surface px-3 py-2 text-sm text-invalid">
                {t('wizard.capacityWarning')}
              </p>
            )}

            <form
              onSubmit={ticketForm.handleSubmit((values) => ticketMutation.mutate(values))}
              noValidate
              className="mt-5 rounded-control border border-dashed border-mist p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">
                  {editingType ? t('org.editEvent') : t('wizard.addType')}
                </h3>
                {editingType && (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setEditingType(null);
                      ticketForm.reset(ticketDefaults);
                    }}
                  >
                    {t('common.cancel')}
                  </Button>
                )}
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label={t('wizard.typeName')} htmlFor="typeName" error={ticketForm.formState.errors.name?.message} required>
                  <Input id="typeName" {...ticketForm.register('name')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('wizard.typePrice')} htmlFor="typePrice" error={ticketForm.formState.errors.price?.message} required>
                    <Input id="typePrice" type="number" min={0} step="0.01" inputMode="decimal" {...ticketForm.register('price', { valueAsNumber: true })} />
                  </Field>
                  <Field label={t('wizard.typeQuantity')} htmlFor="typeQuantity" error={ticketForm.formState.errors.quantity?.message} required>
                    <Input id="typeQuantity" type="number" min={1} inputMode="numeric" {...ticketForm.register('quantity', { valueAsNumber: true })} />
                  </Field>
                </div>
                <Field label={t('wizard.saleStart')} htmlFor="saleStart" error={ticketForm.formState.errors.saleStart?.message} required>
                  <Input id="saleStart" type="datetime-local" {...ticketForm.register('saleStart')} />
                </Field>
                <div className="grid grid-cols-[1fr_90px] gap-3">
                  <Field label={t('wizard.saleEnd')} htmlFor="saleEnd" error={ticketForm.formState.errors.saleEnd?.message} required>
                    <Input id="saleEnd" type="datetime-local" {...ticketForm.register('saleEnd')} />
                  </Field>
                  <Field label={t('wizard.maxPerOrder')} htmlFor="maxPerOrder" error={ticketForm.formState.errors.maxPerOrder?.message}>
                    <Input id="maxPerOrder" type="number" min={1} max={20} inputMode="numeric" {...ticketForm.register('maxPerOrder', { valueAsNumber: true })} />
                  </Field>
                </div>
              </div>

              <Button type="submit" className="mt-3" loading={ticketMutation.isPending}>
                <Plus className="h-4 w-4" aria-hidden />
                {editingType ? t('common.save') : t('wizard.addType')}
              </Button>
            </form>

            <div className="mt-4">
              {event?.ticketTypes.length ? (
                <ul className="divide-y divide-mist overflow-hidden rounded-control border border-mist">
                  {event.ticketTypes.map((type) => (
                    <li key={type.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{type.name}</p>
                        <p className="mt-0.5 text-xs muted">
                          {type.price === 0 ? t('common.free') : money(type.price)} ·{' '}
                          {t('wizard.typeQuantity')}: {number(type.quantity)} · {t('org.sold')}: {number(type.sold)}
                          {type.held > 0 ? ` · held ${number(type.held)}` : ''}
                        </p>
                        <p className="mt-0.5 text-[11px] muted">
                          {dateTime(type.saleStart)} → {dateTime(type.saleEnd)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="quiet" size="sm" onClick={() => startEditType(type)}>
                          <Pencil className="h-4 w-4" aria-hidden />
                          {t('common.edit')}
                        </Button>
                        <Button type="button" variant="quiet" size="sm" onClick={() => setDeleteTypeTarget(type)}>
                          <Trash2 className="h-4 w-4 text-invalid" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-control border border-dashed border-mist p-6 text-center">
                  <p className="text-sm font-semibold">{t('wizard.noTypes')}</p>
                  <p className="mt-1 text-xs muted">{t('wizard.noTypesHint')}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" onClick={() => setStep(0)}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {t('wizard.stepBasic')}
            </Button>
            <Button onClick={() => setStep(2)} disabled={!event?.ticketTypes.length}>
              {t('wizard.continueStaff')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="mt-5 space-y-5">
          <div className="rounded-ticket border border-mist bg-stub p-5 sm:p-6">
            <h2 className="text-lg font-bold">{t('wizard.staffTitle')}</h2>
            <p className="mt-1 text-sm muted">{t('wizard.staffHint')}</p>

            <form onSubmit={submitStaff} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field label={t('org.staffEmail')} htmlFor="staffEmail" error={staffError ?? undefined} className="flex-1">
                <Input
                  id="staffEmail"
                  type="email"
                  value={staffEmail}
                  onChange={(e) => {
                    setStaffEmail(e.target.value);
                    setStaffError(null);
                  }}
                  placeholder="staff1@ems.com"
                />
              </Field>
              <Button type="submit" loading={addStaff.isPending}>
                <Users className="h-4 w-4" aria-hidden />
                {t('org.addStaff')}
              </Button>
            </form>

            <div className="mt-4">
              {staff.length > 0 ? (
                <ul className="divide-y divide-mist overflow-hidden rounded-control border border-mist">
                  {staff.map((member) => (
                    <li key={member.id} className="flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{member.name}</p>
                        <p className="truncate text-xs muted">{member.email}</p>
                      </div>
                      <Button
                        type="button"
                        variant="quiet"
                        size="sm"
                        loading={removeStaff.isPending && removeStaff.variables === member.id}
                        onClick={() => removeStaff.mutate(member.id)}
                      >
                        {t('org.remove')}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-control border border-dashed border-mist p-5 text-center text-sm muted">
                  {t('org.noStaff')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {t('wizard.stepTickets')}
            </Button>
            <div className="flex gap-2">
              <Button variant="quiet" onClick={() => setStep(3)}>
                {t('wizard.skipStaff')}
              </Button>
              <Button onClick={() => setStep(3)}>
                {t('wizard.continueReview')}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Button>
            </div>
          </div>
        </section>
      )}

      {step === 3 && event && (
        <section className="mt-5 space-y-5">
          <div className="rounded-ticket border border-mist bg-stub p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{t('wizard.reviewTitle')}</h2>
                <p className="mt-1 text-sm muted">{t('wizard.reviewHint')}</p>
              </div>
              <EventStatusChip
                status={event.status}
                label={t(statusLabel[event.status] ?? 'common.status')}
              />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide muted">{t('wizard.titleLabel')}</p>
                <p className="mt-1 font-semibold">{event.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm muted">
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
                  {dateTime(event.startAt)}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm muted">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                  {event.location}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">{t('wizard.reviewCapacity')}</p>
                  <p className="nums mt-1 font-semibold">{number(event.capacity)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">{t('wizard.reviewTickets')}</p>
                  <p className="nums mt-1 font-semibold">
                    {t('wizard.ticketTypesCount', { count: event.ticketTypes.length })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">{t('wizard.reviewStaff')}</p>
                  <p className="nums mt-1 font-semibold">{staff.length}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide muted">{t('wizard.reviewRefunds')}</p>
                  <p className="mt-1 text-xs font-semibold">
                    {event.refundable
                      ? t('wizard.refundYes', { hours: event.refundDeadlineHours })
                      : t('wizard.refundNo')}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-mist pt-4">
              <h3 className="text-sm font-bold">{t('wizard.ticketsTitle')}</h3>
              <ul className="mt-2 divide-y divide-mist">
                {event.ticketTypes.map((type) => (
                  <li key={type.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium">{type.name}</span>
                    <span className="nums muted">
                      {type.price === 0 ? t('common.free') : money(type.price)} · {number(type.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 border-t border-mist pt-4">
              <h3 className="text-sm font-bold">{t('wizard.staffTitle')}</h3>
              {staff.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {staff.map((member) => (
                    <Chip key={member.id} tone="neutral">
                      {member.name}
                    </Chip>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm muted">{t('wizard.noStaff')}</p>
              )}
            </div>

            <p className="mt-4 text-xs muted">{t('wizard.publishHint')}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {t('wizard.stepStaff')}
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="quiet" onClick={() => setStep(0)}>
                {t('wizard.stepBasic')}
              </Button>
              {event.status === 'PUBLISHED' ? (
                <Link to={`/events/${event.id}`}>
                  <Button>{t('wizard.viewPublic')}</Button>
                </Link>
              ) : (
                <Button
                  loading={publish.isPending}
                  disabled={event.status === 'CANCELLED' || event.status === 'COMPLETED'}
                  onClick={() => publish.mutate()}
                >
                  {t('wizard.publishNow')}
                </Button>
              )}
              <Button variant="secondary" onClick={() => navigate('/organizer/events')}>
                {t('wizard.backToEvents')}
              </Button>
            </div>
          </div>
        </section>
      )}

      {step === 3 && !event && (
        <div className="mt-5 rounded-ticket border border-dashed border-mist p-8 text-center">
          <p className="text-sm font-semibold">{t('wizard.saveFirst')}</p>
          <Button className="mt-3" onClick={() => setStep(0)}>
            {t('wizard.stepBasic')}
          </Button>
        </div>
      )}

      <Dialog
        open={Boolean(deleteTypeTarget)}
        onClose={() => setDeleteTypeTarget(null)}
        title={t('wizard.deleteTypeTitle')}
        description={t('wizard.deleteTypeBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTypeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={deleteType.isPending}
              onClick={() => deleteTypeTarget && deleteType.mutate(deleteTypeTarget)}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      />
    </div>
  );
}
