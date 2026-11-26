import { prisma } from '../lib/prisma';
import { notFound } from '../lib/errors';

export async function listNotifications(userId: string) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { sentAt: 'desc' },
      take: 100,
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return { items, unread };
}

export async function markRead(userId: string, notificationId: string) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notification || notification.userId !== userId) throw notFound('Notification not found.');
  await prisma.notification.update({ where: { id: notificationId }, data: { isRead: true } });
  return { read: true };
}

export async function markAllRead(userId: string) {
  await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  return { read: true };
}
