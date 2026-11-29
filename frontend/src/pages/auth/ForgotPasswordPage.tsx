import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { AuthShell } from './AuthShell';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Input';
import { authApi, describeError } from '../../lib/api';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = z.object({
    email: z.string().min(1, t('common.required')).email(t('errors.invalidEmail')),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await authApi.forgot(values.email.trim());
      setSent(true);
      setDevToken(result.devResetToken ?? null);
    } catch (err) {
      setServerError(describeError(err, t));
    }
  });

  return (
    <AuthShell
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSubtitle')}
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-ultra hover:underline">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
          {t('common.signIn')}
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-ticket border border-mist bg-stub p-6">
          <MailCheck className="h-7 w-7 text-granted" aria-hidden />
          <p className="mt-3 text-base font-semibold">{t('auth.resetSent')}</p>
          <p className="mt-1 text-sm muted">{t('auth.checkEmail')}</p>
          {devToken && (
            <div className="mt-4 rounded-control border border-dashed border-mist bg-surface p-3">
              <p className="text-xs font-semibold uppercase tracking-wide muted">{t('auth.devLink')}</p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="mt-1 block break-all text-sm text-ultra underline-offset-4 hover:underline"
              >
                /reset-password?token={devToken.slice(0, 18)}…
              </Link>
            </div>
          )}
        </div>
      ) : (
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
          {serverError && (
            <p role="alert" className="rounded-control bg-surface px-3 py-2 text-sm text-invalid">
              {serverError}
            </p>
          )}
          <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
            {t('auth.sendLink')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
