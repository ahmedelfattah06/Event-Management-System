import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Building2, Check, Ticket, UserRound } from 'lucide-react';
import { AuthShell } from './AuthShell';
import { roleHome } from './LoginPage';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { describeError } from '../../lib/api';

export function RegisterPage() {
  const { t } = useTranslation();
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const initialRole = params.get('role') === 'ORGANIZER' ? 'ORGANIZER' : 'ATTENDEE';

  const schema = z
    .object({
      name: z.string().trim().min(2, t('common.required')).max(80),
      email: z.string().min(1, t('common.required')).email(t('errors.invalidEmail')),
      password: z
        .string()
        .min(8, t('auth.passwordHint'))
        .regex(/[A-Za-z]/, t('auth.passwordHint'))
        .regex(/[0-9]/, t('auth.passwordHint')),
      confirmPassword: z.string().min(1, t('common.required')),
      phone: z.string().max(30).optional(),
      role: z.enum(['ATTENDEE', 'ORGANIZER']),
      organizationName: z.string().max(120).optional(),
    })
    .superRefine((values, ctx) => {
      if (values.password !== values.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirmPassword'],
          message: t('auth.passwordsMismatch'),
        });
      }
      if (values.role === 'ORGANIZER' && !values.organizationName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organizationName'],
          message: t('common.required'),
        });
      }
    });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      phone: '',
      role: initialRole,
      organizationName: '',
    },
  });

  const role = watch('role');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await signUp({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        phone: values.phone?.trim() || undefined,
        role: values.role,
        organizationName:
          values.role === 'ORGANIZER' ? values.organizationName?.trim() : undefined,
      });
      toast.success(t('auth.accountCreated'));
      navigate(roleHome(user.role), { replace: true });
    } catch (err) {
      setServerError(describeError(err, t));
    }
  });

  const chooseRole = (next: 'ATTENDEE' | 'ORGANIZER') => {
    setValue('role', next, { shouldValidate: true });
  };

  return (
    <AuthShell
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      footer={
        <p>
          {t('auth.alreadyHave')}{' '}
          <Link to="/login" className="link font-semibold">
            {t('common.signIn')}
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <fieldset>
          <legend className="field-label">{t('nav.account')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'ATTENDEE', label: t('auth.attendee'), icon: Ticket },
                { value: 'ORGANIZER', label: t('auth.organizer'), icon: Building2 },
              ] as const
            ).map(({ value, label, icon: Icon }) => {
              const active = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => chooseRole(value)}
                  aria-pressed={active}
                  className={`flex min-h-[64px] items-start gap-2 rounded-ticket border p-3 text-start transition-colors ${
                    active ? 'border-ultra bg-surface' : 'border-mist bg-stub hover:border-ultra/60'
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ultra" aria-hidden />
                  <span className="text-sm font-semibold leading-snug">{label}</span>
                  {active && <Check className="ms-auto mt-0.5 h-4 w-4 shrink-0 text-ultra" aria-hidden />}
                </button>
              );
            })}
          </div>
          <input type="hidden" {...register('role')} />
          {role === 'ORGANIZER' && (
            <p className="mt-2 text-xs muted">{t('auth.roleHelp')}</p>
          )}
        </fieldset>

        <Field label={t('common.name')} htmlFor="name" error={errors.name?.message} required>
          <div className="relative">
            <UserRound
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              id="name"
              autoComplete="name"
              className="ps-9"
              placeholder={t('auth.namePlaceholder')}
              {...register('name')}
              aria-invalid={Boolean(errors.name)}
            />
          </div>
        </Field>

        <Field label={t('common.email')} htmlFor="email" error={errors.email?.message} required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...register('email')}
            aria-invalid={Boolean(errors.email)}
          />
        </Field>

        {role === 'ORGANIZER' && (
          <Field
            label={t('auth.organizationName')}
            htmlFor="organizationName"
            error={errors.organizationName?.message}
            required
          >
            <Input
              id="organizationName"
              autoComplete="organization"
              placeholder={t('auth.organizationPlaceholder')}
              {...register('organizationName')}
              aria-invalid={Boolean(errors.organizationName)}
            />
          </Field>
        )}

        <Field
          label={t('auth.phoneOptional')}
          htmlFor="phone"
          error={errors.phone?.message}
        >
          <Input id="phone" type="tel" autoComplete="tel" placeholder="+20 100 000 0000" {...register('phone')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('common.password')}
            htmlFor="password"
            error={errors.password?.message}
            hint={t('auth.passwordHint')}
            required
          >
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              {...register('password')}
              aria-invalid={Boolean(errors.password)}
            />
          </Field>
          <Field
            label={t('auth.confirmPassword')}
            htmlFor="confirmPassword"
            error={errors.confirmPassword?.message}
            required
          >
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              {...register('confirmPassword')}
              aria-invalid={Boolean(errors.confirmPassword)}
            />
          </Field>
        </div>

        {serverError && (
          <p role="alert" className="rounded-control bg-surface px-3 py-2 text-sm text-invalid">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
          {t('auth.createAccount')}
        </Button>
        <p className="text-center text-xs muted">{t('auth.noAccountNeeded')}</p>
      </form>
    </AuthShell>
  );
}
