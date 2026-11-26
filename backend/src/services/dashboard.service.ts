import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';
import type { AuthUser } from '../middleware/auth';

async function managedEvent(eventId: string, user: AuthUser) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { ticketTypes: { orderBy: { price: 'asc' } } },
  });
  if (!event) throw notFound('Event not found.');
  if (user.role !== 'ADMIN' && event.organizerId !== user.id) {
    throw forbidden('This dashboard belongs to another organizer.');
  }
  return event;
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function eventDashboard(eventId: string, user: AuthUser) {
  const event = await managedEvent(eventId, user);

  const ticketsSold = event.ticketTypes.reduce((s, t) => s + t.sold, 0);
  const [confirmedAgg, pendingBookings, checkedIn, payments, recentBookings, latestCheckIns] =
    await Promise.all([
      prisma.booking.aggregate({
        where: { eventId, status: 'CONFIRMED' },
        _count: true,
      }),
      prisma.booking.count({ where: { eventId, status: 'PENDING' } }),
      prisma.attendance.count({ where: { ticket: { booking: { eventId } } } }),
      prisma.payment.findMany({
        where: { booking: { eventId }, status: 'SUCCESS' },
        select: { amount: true, paidAt: true },
        orderBy: { paidAt: 'asc' },
      }),
      prisma.booking.findMany({
        where: { eventId },
        include: {
          user: { select: { name: true, email: true } },
          _count: { select: { tickets: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.attendance.findMany({
        where: { ticket: { booking: { eventId } } },
        include: {
          ticket: { include: { ticketType: true, booking: { include: { user: true } } } },
          staff: { select: { name: true } },
        },
        orderBy: { checkInTime: 'desc' },
        take: 8,
      }),
    ]);

  const revenue = payments.reduce((s, p) => s + p.amount, 0);

  const byDay = new Map<string, { tickets: number; revenue: number }>();
  const days: { date: string; tickets: number; revenue: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ date: dayKey(d), tickets: 0, revenue: 0 });
  }
  const dayIndex = new Map(days.map((d) => [d.date, d]));
  for (const p of payments) {
    const bucket = dayIndex.get(dayKey(p.paidAt));
    if (bucket) {
      bucket.revenue += p.amount;
      byDay.set(bucket.date, bucket);
    }
  }
  // tickets sold per day come from the tickets' issue dates for this event
  const tickets = await prisma.ticket.findMany({
    where: { booking: { eventId }, status: { not: 'CANCELLED' } },
    select: { issuedAt: true },
  });
  for (const t of tickets) {
    const bucket = dayIndex.get(dayKey(t.issuedAt));
    if (bucket) bucket.tickets += 1;
  }

  const checkInsByHour = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const allCheckIns = await prisma.attendance.findMany({
    where: { ticket: { booking: { eventId } } },
    select: { checkInTime: true },
  });
  for (const c of allCheckIns) checkInsByHour[c.checkInTime.getHours()].count += 1;

  return {
    event: {
      id: event.id,
      title: event.title,
      startAt: event.startAt,
      endAt: event.endAt,
      status: event.status,
      capacity: event.capacity,
      location: event.location,
      imageUrl: event.imageUrl,
    },
    totals: {
      ticketsSold,
      revenue,
      occupancyPercent: event.capacity ? Math.round((ticketsSold / event.capacity) * 100) : 0,
      checkedIn,
      checkInPercent: ticketsSold ? Math.round((checkedIn / ticketsSold) * 100) : 0,
      pendingBookings,
      confirmedBookings: confirmedAgg._count,
    },
    salesByDay: days,
    byTicketType: event.ticketTypes.map((t) => ({
      name: t.name,
      sold: t.sold,
      revenue: t.sold * t.price,
      quantity: t.quantity,
    })),
    checkInsByHour,
    recentBookings: recentBookings.map((b) => ({
      id: b.id,
      name: b.user.name,
      email: b.user.email,
      total: b.totalAmount,
      status: b.status,
      createdAt: b.createdAt,
      tickets: b._count.tickets,
    })),
    latestCheckIns: latestCheckIns.map((c) => ({
      id: c.id,
      name: c.ticket.holderName,
      ticketType: c.ticket.ticketType.name,
      ticketCode: c.ticket.ticketCode,
      checkInTime: c.checkInTime,
      method: c.method,
      staff: c.staff?.name ?? 'Gate staff',
    })),
  };
}

export async function attendees(
  eventId: string,
  user: AuthUser,
  query: { search?: string; status: 'ALL' | 'VALID' | 'USED' | 'CANCELLED'; page: number; limit: number },
) {
  await managedEvent(eventId, user);
  const where = {
    booking: { eventId },
    ...(query.status !== 'ALL' ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { holderName: { contains: query.search } },
            { ticketCode: { contains: query.search } },
            { booking: { user: { email: { contains: query.search } } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
      include: {
        ticketType: true,
        attendance: true,
        booking: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
      orderBy: { issuedAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.ticket.count({ where }),
  ]);

  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

const csvCell = (value: unknown) => {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function attendeesCsv(eventId: string, user: AuthUser) {
  const event = await managedEvent(eventId, user);
  const tickets = await prisma.ticket.findMany({
    where: { booking: { eventId } },
    include: {
      ticketType: true,
      attendance: true,
      booking: { include: { user: { select: { name: true, email: true } } } },
    },
    orderBy: { issuedAt: 'asc' },
  });

  const header = [
    'Ticket code',
    'Holder',
    'Email',
    'Ticket type',
    'Price',
    'Status',
    'Issued at',
    'Checked in at',
    'Check-in method',
  ];
  const rows = tickets.map((t) => [
    t.ticketCode,
    t.holderName,
    t.booking.user.email,
    t.ticketType.name,
    t.ticketType.price,
    t.status,
    t.issuedAt.toISOString(),
    t.attendance?.checkInTime.toISOString() ?? '',
    t.attendance?.method ?? '',
  ]);
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  return { csv: '\uFEFF' + csv, filename: `${event.title.replace(/[^a-z0-9]+/gi, '-')}-attendees.csv` };
}
