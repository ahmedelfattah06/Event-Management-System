import { prisma } from '../lib/prisma';
import { comparePassword, hashPassword, randomToken, signAccessToken } from '../lib/security';
import { badRequest, notFound, unauthorized } from '../lib/errors';
import { env } from '../lib/env';
import { sendMail, welcomeEmail, passwordResetEmail } from '../lib/mailer';
import type { z } from 'zod';
import type {
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateMeSchema,
} from '../validation/schemas';

const publicUser = (u: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isApproved: boolean;
  organizationName: string | null;
  createdAt: Date;
}) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  isActive: u.isActive,
  isApproved: u.isApproved,
  organizationName: u.organizationName,
  createdAt: u.createdAt,
});

export async function register(input: z.infer<typeof registerSchema>) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw badRequest('EMAIL_TAKEN', 'An account with this email already exists.');

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      phone: input.phone || null,
      role: input.role,
      isApproved: input.role !== 'ORGANIZER',
      organizationName: input.role === 'ORGANIZER' ? input.organizationName || null : null,
    },
  });

  sendMail({ to: user.email, subject: 'Welcome to EMS', html: welcomeEmail(user.name) }).catch((e) =>
    console.error('[mail] welcome failed', e),
  );

  const token = signAccessToken({ sub: user.id, role: user.role });
  return { user: publicUser(user), token };
}

export async function login(input: z.infer<typeof loginSchema>) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) throw unauthorized('Email or password is incorrect.');
  if (!(await comparePassword(input.password, user.passwordHash))) {
    throw unauthorized('Email or password is incorrect.');
  }
  if (!user.isActive) {
    throw unauthorized('This account is deactivated. Contact an administrator.');
  }
  const token = signAccessToken({ sub: user.id, role: user.role });
  return { user: publicUser(user), token };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('Account not found.');
  return publicUser(user);
}

export async function updateMe(userId: string, input: z.infer<typeof updateMeSchema>) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.organizationName !== undefined ? { organizationName: input.organizationName } : {}),
    },
  });
  return publicUser(user);
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return { sent: true as const };

  const token = randomToken(24);
  await prisma.user.update({
    where: { id: user.id },
    data: { resetToken: token, resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  });
  const link = `${env.frontendUrl}/reset-password?token=${token}`;
  sendMail({
    to: user.email,
    subject: 'Reset your EMS password',
    html: passwordResetEmail(user.name, link),
  }).catch((e) => console.error('[mail] reset failed', e));

  console.log(`[auth] password reset for ${email}: ${link}`);
  return { sent: true as const, ...(env.isProd ? {} : { devResetToken: token }) };
}

export async function resetPassword(input: z.infer<typeof resetPasswordSchema>) {
  const user = await prisma.user.findFirst({
    where: { resetToken: input.token, resetTokenExpiresAt: { gt: new Date() } },
  });
  if (!user) throw badRequest('INVALID_RESET_TOKEN', 'This reset link is invalid or has expired.');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(input.password),
      resetToken: null,
      resetTokenExpiresAt: null,
    },
  });
  return { reset: true };
}
