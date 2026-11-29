import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { BadgeCheck, LogOut, Mail, Moon, Sun } from 'lucide-react';
import { authApi, describeError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useFormatters } from '../lib/format';
import { Button } from '../components/ui/Button';
import { Field, Input } from '../components/ui/Input';
import { Chip } from '../components/ui/Chip';
import { PageHeader } from '../components/ui/Feedback';

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { date } = useFormatters();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = z.object({
    name: z.string().trim().min(2, t('common.required')).max(80),
    phone: z.string().trim().max(30).optional(),
    organizationName: z.string().trim().max(120).optional(),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: user?.name ?? '',
      phone: user?.phone ?? '',
      organizationName: user?.organizationName ?? '',
    },
  });

  useEffect(() => {
    if (!user) return;
    reset({
      name: user.name,
      phone: user.phone ?? '',
      organizationName: user.organizationName ?? '',
    });
  }, [user, reset]);

  if (!user) return null;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await authApi.updateMe({
        name: values.name.trim(),
        phone: values.phone?.trim() || null,
        ...(user.role === 'ORGANIZER'
          ? { organizationName: values.organizationName?.trim() || null }
          : {}),
      });
      await refreshUser();
      toast.success(t('profile.saved'));
    } catch (err) {
      setServerError(describeError(err, t));
    }
  });

  return (
    <div className="page py-8 lg:py-12">
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section className="rounded-ticket border border-mist bg-stub p-5 sm:p-6">
          <h2 className="text-lg font-bold">{t('profile.details')}</h2>
          <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
            <Field label={t('common.name')} htmlFor="name" error={errors.name?.message} required>
              <Input id="name" autoComplete="name" {...register('name')} />
            </Field>

            <Field label={t('common.email')} htmlFor="email" hint={t('profile.emailLocked')}>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <Input
                  id="email"
                  value={user.email}
                  readOnly
                  disabled
                  className="nums ps-9 opacity-80"
                />
              </div>
            </Field>

            <Field label={t('common.phone')} htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" type="tel" autoComplete="tel" {...register('phone')} />
            </Field>

            {user.role === 'ORGANIZER' && (
              <Field
                label={t('auth.organizationName')}
                htmlFor="organizationName"
                error={errors.organizationName?.message}
              >
                <Input id="organizationName" autoComplete="organization" {...register('organizationName')} />
              </Field>
            )}

            {serverError && (
              <p role="alert" className="rounded-control bg-surface px-3 py-2 text-sm text-invalid">
                {serverError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
                {isSubmitting ? t('common.saving') : t('common.save')}
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={!isDirty}
                onClick={() =>
                  reset({
                    name: user.name,
                    phone: user.phone ?? '',
                    organizationName: user.organizationName ?? '',
                  })
                }
              >
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="rounded-ticket border border-mist bg-stub p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-lg font-bold text-paper">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{user.name}</p>
                <p className="truncate text-xs muted">{user.email}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Chip tone="ultra">{t(`roles.${user.role.toLowerCase()}`)}</Chip>
              {user.role === 'ORGANIZER' && (
                <Chip tone={user.isApproved ? 'granted' : 'marigold'}>
                  <BadgeCheck className="h-3 w-3" aria-hidden />
                  {user.isApproved ? t('admin.approved') : t('org.pendingApproval')}
                </Chip>
              )}
            </div>
            {user.createdAt && (
              <p className="mt-4 text-xs muted">
                {t('profile.memberSince', { date: date(user.createdAt) })}
              </p>
            )}
            {user.role === 'ORGANIZER' && !user.isApproved && (
              <p className="mt-3 rounded-control bg-surface px-3 py-2 text-xs muted">
                {t('profile.organizerPending')}
              </p>
            )}
          </section>

          <section className="rounded-ticket border border-mist bg-stub p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide muted">
              {t('common.language')} · {t('common.theme')}
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'en', label: t('common.english') },
                  { value: 'ar', label: t('common.arabic') },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => void i18n.changeLanguage(option.value)}
                  aria-pressed={i18n.language === option.value}
                  className={`min-h-[44px] rounded-control border text-sm font-semibold ${
                    i18n.language === option.value
                      ? 'border-ultra bg-surface text-ultra'
                      : 'border-mist hover:border-ultra/60'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'light', label: t('common.light'), icon: Sun },
                  { value: 'dark', label: t('common.dark'), icon: Moon },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTheme(value)}
                  aria-pressed={theme === value}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control border text-sm font-semibold ${
                    theme === value
                      ? 'border-ultra bg-surface text-ultra'
                      : 'border-mist hover:border-ultra/60'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-ticket border border-mist bg-stub p-5">
            <h2 className="text-sm font-semibold">{t('profile.security')}</h2>
            <p className="mt-1 text-xs muted">{t('profile.securityText')}</p>
            <Button
              variant="secondary"
              className="mt-3"
              onClick={() => {
                logout();
                toast.success(t('profile.signedOut'));
                navigate('/');
              }}
            >
              <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              {t('common.signOut')}
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
