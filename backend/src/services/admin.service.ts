import { prisma } from '../lib/prisma';
import { badRequest, notFound } from '../lib/errors';
import { notify } from '../lib/notify';
import type { AuthUser } from '../middleware/auth';

export async function listUsers(query: { search?: string; role?: string }) {
  const users = await prisma.user.findMany({
    where: {
      ...(query.role && query.role !== 'ALL' ? { role: query.role } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search } },
              { email: { contains: query.search } },
              { organizationName: { contains: query.search } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      isApproved: true,
      organizationName: true,
      createdAt: true,
      _count: { select: { events: true, bookings: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return users;
}

export async function updateUser(admin: AuthUser, userId: string, input: {
  role?: string;
  isActive?: boolean;
  isApproved?: boolean;
}) {
  if (admin.id === userId && (input.role || input.isActive === false)) {
    throw badRequest('SELF_CHANGE', 'You cannot change your own role or deactivate your account.');
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found.');
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.role ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.isApproved !== undefined ? { isApproved: input.isApproved } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      isApproved: true,
      organizationName: true,
    },
  });
  if (input.isApproved === true && user.role === 'ORGANIZER') {
    await notify(
      user.id,
      'ORGANIZER_APPROVED',
      'Your organizer account is approved. You can publish events now.',
      '/organizer',
    );
  }
  return updated;
}

export async function listAllEvents(query: { status?: string; search?: string }) {
  const events = await prisma.event.findMany({
    where: {
      ...(query.status && query.status !== 'ALL' ? { status: query.status } : {}),
      ...(query.search ? { title: { contains: query.search } } : {}),
    },
    include: {
      organizer: { select: { id: true, name: true, email: true, organizationName: true } },
      ticketTypes: true,
      _count: { select: { bookings: true, staff: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return events.map((e) => ({
    ...e,
    ticketsSold: e.ticketTypes.reduce((s, t) => s + t.sold, 0),
  }));
}

export async function approveEvent(eventId: string, admin: AuthUser) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw notFound('Event not found.');
  if (event.status !== 'PENDING_APPROVAL') {
    throw badRequest('NOT_PENDING', 'Only events waiting for approval can be approved.');
  }
  if (event.startAt <= new Date()) {
    throw badRequest('START_IN_PAST', 'This event starts in the past. Ask the organizer to update it.');
  }
  const updated = await prisma.event.update({ where: { id: eventId }, data: { status: 'PUBLISHED' } });
  await notify(
    event.organizerId,
    'EVENT_APPROVED',
    `"${event.title}" was approved and is now live.`,
    `/organizer/events/${event.id}/dashboard`,
  );
  return updated;
}

export async function unpublishEvent(eventId: string, admin: AuthUser) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw notFound('Event not found.');
  if (event.status !== 'PUBLISHED') {
    throw badRequest('NOT_PUBLISHED', 'Only published events can be unpublished.');
  }
  const updated = await prisma.event.update({ where: { id: eventId }, data: { status: 'DRAFT' } });
  await notify(
    event.organizerId,
    'EVENT_UNPUBLISHED',
    `"${event.title}" was unpublished by an administrator.`,
    `/organizer/events/${event.id}`,
  );
  return updated;
}

export async function adminStats() {
  const [users, events, tickets, payments, bookings, pendingOrganizers, pendingEvents] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: true }),
      prisma.event.groupBy({ by: ['status'], _count: true }),
      prisma.ticket.count({ where: { status: { not: 'CANCELLED' } } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.booking.count({ where: { status: 'CONFIRMED' } }),
      prisma.user.count({ where: { role: 'ORGANIZER', isApproved: false } }),
      prisma.event.count({ where: { status: 'PENDING_APPROVAL' } }),
    ]);
  return {
    users: {
      total: users.reduce((s, u) => s + u._count, 0),
      byRole: Object.fromEntries(users.map((u) => [u.role, u._count])),
    },
    events: {
      total: events.reduce((s, e) => s + e._count, 0),
      byStatus: Object.fromEntries(events.map((e) => [e.status, e._count])),
    },
    ticketsSold: tickets,
    revenue: payments._sum.amount ?? 0,
    confirmedBookings: bookings,
    pendingOrganizers,
    pendingEvents,
  };
}

export async function listPendingOrganizers() {
  return prisma.user.findMany({
    where: { role: 'ORGANIZER', isApproved: false },
    select: {
      id: true,
      name: true,
      email: true,
      organizationName: true,
      phone: true,
      createdAt: true,
      _count: { select: { events: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
}
