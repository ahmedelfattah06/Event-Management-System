import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { KeyRound } from 'lucide-react';
import { AuthShell } from './AuthShell';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Input';
import { authApi, describeError } from '../../lib/api';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = z
    .object({
      password: z
        .string()
        .min(8, t('auth.passwordHint'))
        .regex(/[A-Za-z]/, t('auth.passwordHint'))
        .regex(/[0-9]/, t('auth.passwordHint')),
      confirmPassword: z.string().min(1, t('common.required')),
    })
    .superRefine((values, ctx) => {
      if (values.password !== values.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirmPassword'],
          message: t('auth.passwordsMismatch'),
        });
      }
    });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await authApi.reset(token, values.password);
      toast.success(t('auth.resetDone'));
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(describeError(err, t));
    }
  });

  if (!token) {
    return (
      <AuthShell
        title={t('auth.resetTitle')}
        subtitle={t('errors.invalidReset')}
        footer={
          <Link to="/forgot-password" className="font-semibold text-ultra hover:underline">
            {t('auth.sendLink')}
          </Link>
        }
      >
        <div className="rounded-ticket border border-dashed border-mist p-6">
          <KeyRound className="h-7 w-7 text-used" aria-hidden />
          <p className="mt-3 text-sm muted">{t('errors.invalidReset')}</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t('auth.resetTitle')}
      subtitle={t('auth.resetSubtitle')}
      footer={
        <Link to="/login" className="font-semibold text-ultra hover:underline">
          {t('common.signIn')}
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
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
        {serverError && (
          <p role="alert" className="rounded-control bg-surface px-3 py-2 text-sm text-invalid">
            {serverError}
          </p>
        )}
        <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
          {t('auth.resetPassword')}
        </Button>
      </form>
    </AuthShell>
  );
}
