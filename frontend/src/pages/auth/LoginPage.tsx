import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { AuthShell } from './AuthShell';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { describeError } from '../../lib/api';
import type { Role } from '../../lib/types';

const demoAccounts: { email: string; password: string; role: Role }[] = [
  { email: 'attendee1@ems.com', password: 'Pass@1234', role: 'ATTENDEE' },
  { email: 'organizer@ems.com', password: 'Pass@1234', role: 'ORGANIZER' },
  { email: 'staff1@ems.com', password: 'Staff@1234', role: 'STAFF' },
  { email: 'admin@ems.com', password: 'Admin@123', role: 'ADMIN' },
];

export function roleHome(role: Role) {
  if (role === 'ADMIN') return '/admin';
  if (role === 'ORGANIZER') return '/organizer';
  if (role === 'STAFF') return '/scanner';
  return '/tickets';
}

function safeRedirect(raw: string | null) {
  if (!raw) return null;
  const value = raw.startsWith('%2F') ? decodeURIComponent(raw) : raw;
  return value.startsWith('/') && !value.startsWith('//') ? value : null;
}

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = z.object({
    email: z.string().min(1, t('common.required')).email(t('errors.invalidEmail')),
    password: z.string().min(1, t('common.required')),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await login(values.email.trim(), values.password);
      toast.success(t('auth.welcomeBack'));
      navigate(safeRedirect(params.get('redirect')) ?? roleHome(user.role), { replace: true });
    } catch (err) {
      setServerError(describeError(err, t));
    }
  });

  const fill = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
    setServerError(null);
  };

  return (
    <AuthShell
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <p>
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="link font-semibold">
            {t('auth.createAccount')}
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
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
        <Field
          label={t('common.password')}
          htmlFor="password"
          error={errors.password?.message}
          required
        >
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            {...register('password')}
            aria-invalid={Boolean(errors.password)}
          />
        </Field>

        <div className="flex items-center justify-between gap-2">
          <Link to="/forgot-password" className="link text-sm font-medium">
            {t('auth.forgot')}
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] muted">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            JWT · 7 days
          </span>
        </div>

        {serverError && (
          <p role="alert" className="rounded-control bg-surface px-3 py-2 text-sm text-invalid">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
          {t('common.signIn')}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
        </Button>
      </form>

      <div className="mt-8 rounded-ticket border border-dashed border-mist p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('auth.demoTitle')}
        </p>
        <p className="mt-1 text-xs muted">{t('auth.demoHint')}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => fill(account.email, account.password)}
              className="rounded-control border border-mist bg-surface px-3 py-2 text-start text-xs transition-colors hover:border-ultra"
            >
              <span className="block font-semibold text-ink">{t(`roles.${account.role.toLowerCase()}`)}</span>
              <span className="block truncate text-[11px] muted">{account.email}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
