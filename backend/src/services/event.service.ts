import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { notify } from '../lib/notify';
import { sendMail, eventCancelledEmail } from '../lib/mailer';
import type { EventInput, TicketTypeInput } from '../validation/schemas';
import type { AuthUser } from '../middleware/auth';

const eventInclude = {
  organizer: { select: { id: true, name: true, organizationName: true, email: true } },
  ticketTypes: { orderBy: { price: 'asc' as const } },
} satisfies Prisma.EventInclude;

type EventWithTypes = Prisma.EventGetPayload<{ include: typeof eventInclude }>;

const availableOf = (t: { quantity: number; sold: number; held: number }) =>
  Math.max(0, t.quantity - t.sold - t.held);

function decorate(event: EventWithTypes) {
  const types = event.ticketTypes.map((t) => ({
    ...t,
    available: availableOf(t),
  }));
  const minPrice = types.length ? Math.min(...types.map((t) => t.price)) : 0;
  const availability = types.reduce((sum, t) => sum + t.available, 0);
  return {
    ...event,
    ticketTypes: types,
    minPrice,
    availability,
    soldOut: types.length === 0 || availability === 0,
    isFree: types.length > 0 && types.every((t) => t.price === 0),
  };
}

export async function listPublicEvents(query: {
  search?: string;
  category?: string;
  dateFrom?: Date;
  dateTo?: Date;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: 'date' | 'priceAsc' | 'priceDesc' | 'newest';
  page: number;
  limit: number;
}) {
  const now = new Date();
  const where: Prisma.EventWhereInput = {
    status: 'PUBLISHED',
    endAt: { gte: now },
    ...(query.category ? { category: query.category } : {}),
    ...(query.location ? { location: { contains: query.location } } : {}),
    ...(query.dateFrom || query.dateTo
      ? {
          startAt: {
            ...(query.dateFrom ? { gte: query.dateFrom } : {}),
            ...(query.dateTo ? { lte: query.dateTo } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search } },
            { description: { contains: query.search } },
            { location: { contains: query.search } },
            { category: { contains: query.search } },
          ],
        }
      : {}),
  };

  const all = (await prisma.event.findMany({ where, include: eventInclude })).map(decorate);

  const filtered = all.filter((e) => {
    if (query.minPrice !== undefined && e.minPrice < query.minPrice) return false;
    if (query.maxPrice !== undefined && e.minPrice > query.maxPrice) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (query.sort === 'priceAsc') return a.minPrice - b.minPrice;
    if (query.sort === 'priceDesc') return b.minPrice - a.minPrice;
    if (query.sort === 'newest') return b.createdAt.getTime() - a.createdAt.getTime();
    return a.startAt.getTime() - b.startAt.getTime();
  });

  const total = filtered.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: filtered.slice(start, start + query.limit),
    total,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getPublicEvent(id: string) {
  const event = await prisma.event.findUnique({ where: { id }, include: eventInclude });
  if (!event || event.status !== 'PUBLISHED') throw notFound('This event is not available.');
  return decorate(event);
}

export async function getOrganizerEvents(user: AuthUser) {
  const events = await prisma.event.findMany({
    where: user.role === 'ADMIN' ? {} : { organizerId: user.id },
    include: eventInclude,
    orderBy: { createdAt: 'desc' },
  });

  const withStats = await Promise.all(
    events.map(async (event) => {
      const [bookings, revenue, checkedIn] = await Promise.all([
        prisma.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } }),
        prisma.payment.aggregate({
          where: { booking: { eventId: event.id }, status: 'SUCCESS' },
          _sum: { amount: true },
        }),
        prisma.attendance.count({ where: { ticket: { booking: { eventId: event.id } } } }),
      ]);
      const sold = event.ticketTypes.reduce((s, t) => s + t.sold, 0);
      return {
        ...decorate(event),
        stats: {
          sold,
          revenue: revenue._sum.amount ?? 0,
          confirmedBookings: bookings,
          checkedIn,
        },
      };
    }),
  );
  return withStats;
}

export async function getEventForManager(eventId: string, user: AuthUser) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, include: eventInclude });
  if (!event) throw notFound('Event not found.');
  if (user.role !== 'ADMIN' && event.organizerId !== user.id) {
    throw forbidden('This event belongs to another organizer.');
  }
  return decorate(event);
}

function assertEventWindow(input: { startAt: Date; endAt: Date }) {
  if (Number.isNaN(input.startAt.getTime()) || Number.isNaN(input.endAt.getTime())) {
    throw badRequest('INVALID_DATE', 'Enter valid start and end dates.');
  }
  if (input.startAt <= new Date()) {
    throw badRequest('START_IN_PAST', 'The start date must be in the future.');
  }
  if (input.endAt <= input.startAt) {
    throw badRequest('INVALID_WINDOW', 'The end date must be after the start date.');
  }
}

export async function createEvent(user: AuthUser, input: EventInput) {
  assertEventWindow(input);
  return prisma.event.create({
    data: {
      organizerId: user.id,
      title: input.title,
      description: input.description,
      category: input.category,
      location: input.location,
      startAt: input.startAt,
      endAt: input.endAt,
      capacity: input.capacity,
      imageUrl: input.imageUrl || null,
      refundable: input.refundable ?? true,
      refundDeadlineHours: input.refundDeadlineHours ?? 24,
      status: 'DRAFT',
    },
    include: eventInclude,
  });
}

export async function updateEvent(eventId: string, user: AuthUser, input: Partial<EventInput>) {
  const event = await getEventForManager(eventId, user);
  if (event.status === 'CANCELLED' || event.status === 'COMPLETED') {
    throw badRequest('EVENT_CLOSED', 'This event can no longer be edited.');
  }
  const startAt = input.startAt ?? event.startAt;
  const endAt = input.endAt ?? event.endAt;
  assertEventWindow({ startAt, endAt });
  if (input.capacity !== undefined) {
    const totalQty = event.ticketTypes.reduce((s, t) => s + t.quantity, 0);
    if (input.capacity < totalQty) {
      throw badRequest(
        'CAPACITY_TOO_SMALL',
        `Capacity must be at least the ${totalQty} tickets already created.`,
      );
    }
  }
  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.startAt !== undefined ? { startAt: input.startAt } : {}),
      ...(input.endAt !== undefined ? { endAt: input.endAt } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
      ...(input.refundable !== undefined ? { refundable: input.refundable } : {}),
      ...(input.refundDeadlineHours !== undefined
        ? { refundDeadlineHours: input.refundDeadlineHours }
        : {}),
    },
    include: eventInclude,
  });
  return decorate(updated);
}

export async function deleteEvent(eventId: string, user: AuthUser) {
  const event = await getEventForManager(eventId, user);
  if (event.status !== 'DRAFT') {
    throw badRequest('NOT_DRAFT', 'Only draft events can be deleted. Cancel a published event instead.');
  }
  await prisma.event.delete({ where: { id: eventId } });
  return { deleted: true };
}

export async function publishEvent(eventId: string, user: AuthUser) {
  const event = await getEventForManager(eventId, user);
  if (event.status === 'PUBLISHED') return decorate(event);
  if (event.status === 'CANCELLED' || event.status === 'COMPLETED') {
    throw badRequest('EVENT_CLOSED', 'This event cannot be published.');
  }
  if (event.ticketTypes.length === 0) {
    throw badRequest('NO_TICKET_TYPES', 'Add at least one ticket type before publishing.');
  }
  if (event.startAt <= new Date()) {
    throw badRequest('START_IN_PAST', 'Move the start date into the future before publishing.');
  }
  const totalQty = event.ticketTypes.reduce((s, t) => s + t.quantity, 0);
  if (totalQty > event.capacity) {
    throw badRequest('CAPACITY_EXCEEDED', 'Ticket quantities exceed the event capacity.');
  }
  const status = user.isApproved ? 'PUBLISHED' : 'PENDING_APPROVAL';
  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { status },
    include: eventInclude,
  });
  if (status === 'PENDING_APPROVAL') {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN', isActive: true } });
    await Promise.all(
      admins.map((a) =>
        notify(a.id, 'EVENT_APPROVAL', `"${event.title}" is waiting for approval.`, '/admin/approvals'),
      ),
    );
  }
  return decorate(updated);
}

export async function cancelEvent(eventId: string, user: AuthUser) {
  const event = await getEventForManager(eventId, user);
  if (event.status === 'CANCELLED') return decorate(event);
  if (event.status === 'COMPLETED') throw badRequest('EVENT_COMPLETED', 'This event has ended.');

  const bookings = await prisma.booking.findMany({
    where: { eventId, status: { in: ['PENDING', 'CONFIRMED'] } },
    include: { items: true, tickets: true, payment: true, user: true },
  });

  await prisma.$transaction(async (tx) => {
    for (const booking of bookings) {
      if (booking.status === 'PENDING') {
        for (const item of booking.items) {
          await tx.ticketType.updateMany({
            where: { id: item.ticketTypeId, held: { gte: item.quantity } },
            data: { held: { decrement: item.quantity } },
          });
        }
      } else {
        for (const item of booking.items) {
          await tx.ticketType.updateMany({
            where: { id: item.ticketTypeId, sold: { gte: item.quantity } },
            data: { sold: { decrement: item.quantity } },
          });
        }
        await tx.ticket.updateMany({
          where: { bookingId: booking.id },
          data: { status: 'CANCELLED' },
        });
        if (booking.payment?.status === 'SUCCESS') {
          await tx.payment.update({ where: { id: booking.payment.id }, data: { status: 'REFUNDED' } });
        }
      }
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    }
    await tx.event.update({ where: { id: eventId }, data: { status: 'CANCELLED' } });
  });

  for (const booking of bookings) {
    await notify(
      booking.userId,
      'EVENT_CANCELLED',
      `"${event.title}" was cancelled.${booking.payment?.status === 'SUCCESS' ? ' Your payment is being refunded.' : ''}`,
      '/tickets',
    );
    sendMail({
      to: booking.user.email,
      subject: `Event cancelled: ${event.title}`,
      html: eventCancelledEmail({
        name: booking.user.name,
        eventTitle: event.title,
        amount: booking.totalAmount,
      }),
    }).catch((e) => console.error('[mail] event cancelled failed', e));
  }

  return { cancelled: true };
}

export async function addTicketType(eventId: string, user: AuthUser, input: TicketTypeInput) {
  const event = await getEventForManager(eventId, user);
  if (event.status === 'CANCELLED' || event.status === 'COMPLETED') {
    throw badRequest('EVENT_CLOSED', 'This event can no longer be edited.');
  }
  if (input.saleStart >= input.saleEnd) {
    throw badRequest('INVALID_SALE_WINDOW', 'Ticket sales must end after they start.');
  }
  if (input.saleEnd > event.endAt) {
    throw badRequest('SALE_AFTER_EVENT', 'Ticket sales must end before the event ends.');
  }
  const totalQty = event.ticketTypes.reduce((s, t) => s + t.quantity, 0) + input.quantity;
  if (totalQty > event.capacity) {
    throw badRequest(
      'CAPACITY_EXCEEDED',
      `These tickets would exceed the event capacity of ${event.capacity}.`,
    );
  }
  return prisma.ticketType.create({ data: { eventId, ...input } });
}

export async function updateTicketType(
  eventId: string,
  ticketTypeId: string,
  user: AuthUser,
  input: Partial<TicketTypeInput>,
) {
  const event = await getEventForManager(eventId, user);
  const type = event.ticketTypes.find((t) => t.id === ticketTypeId);
  if (!type) throw notFound('Ticket type not found.');
  if (input.quantity !== undefined && input.quantity < type.sold + type.held) {
    throw badRequest(
      'QUANTITY_TOO_SMALL',
      `Quantity cannot go below the ${type.sold + type.held} tickets already sold or held.`,
    );
  }
  const others = event.ticketTypes
    .filter((t) => t.id !== ticketTypeId)
    .reduce((s, t) => s + t.quantity, 0);
  const quantity = input.quantity ?? type.quantity;
  if (others + quantity > event.capacity) {
    throw badRequest('CAPACITY_EXCEEDED', `This would exceed the event capacity of ${event.capacity}.`);
  }
  const saleStart = input.saleStart ?? type.saleStart;
  const saleEnd = input.saleEnd ?? type.saleEnd;
  if (saleStart >= saleEnd) throw badRequest('INVALID_SALE_WINDOW', 'Sales must end after they start.');
  return prisma.ticketType.update({ where: { id: ticketTypeId }, data: input });
}

export async function deleteTicketType(eventId: string, ticketTypeId: string, user: AuthUser) {
  const event = await getEventForManager(eventId, user);
  const type = event.ticketTypes.find((t) => t.id === ticketTypeId);
  if (!type) throw notFound('Ticket type not found.');
  if (type.sold > 0 || type.held > 0) {
    throw conflict('TICKETS_IN_USE', 'Tickets of this type are already sold or held.');
  }
  await prisma.ticketType.delete({ where: { id: ticketTypeId } });
  return { deleted: true };
}

export async function listStaff(eventId: string, user: AuthUser) {
  await getEventForManager(eventId, user);
  const rows = await prisma.eventStaff.findMany({
    where: { eventId },
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
  });
  return rows.map((r) => r.user);
}

export async function addStaff(eventId: string, user: AuthUser, email: string) {
  await getEventForManager(eventId, user);
  const staff = await prisma.user.findUnique({ where: { email } });
  if (!staff) throw notFound('No account uses that email.');
  if (staff.role !== 'STAFF') {
    throw badRequest('NOT_STAFF', 'That account is not a gate staff account.');
  }
  const existing = await prisma.eventStaff.findUnique({
    where: { eventId_userId: { eventId, userId: staff.id } },
  });
  if (existing) throw conflict('ALREADY_ASSIGNED', 'That staff member is already assigned.');
  await prisma.eventStaff.create({ data: { eventId, userId: staff.id } });
  await notify(staff.id, 'STAFF_ASSIGNED', 'You were assigned to a new event gate.', '/scanner');
  return { id: staff.id, name: staff.name, email: staff.email, role: staff.role };
}

export async function removeStaff(eventId: string, userId: string, user: AuthUser) {
  await getEventForManager(eventId, user);
  await prisma.eventStaff.deleteMany({ where: { eventId, userId } });
  return { removed: true };
}

export async function staffEvents(user: AuthUser) {
  const rows = await prisma.eventStaff.findMany({
    where: { userId: user.id },
    include: {
      event: {
        include: {
          ticketTypes: true,
          _count: { select: { bookings: true } },
        },
      },
    },
  });
  const events = await Promise.all(
    rows.map(async ({ event }) => {
      const sold = event.ticketTypes.reduce((s, t) => s + t.sold, 0);
      const checkedIn = await prisma.attendance.count({
        where: { ticket: { booking: { eventId: event.id } } },
      });
      return {
        id: event.id,
        title: event.title,
        location: event.location,
        startAt: event.startAt,
        endAt: event.endAt,
        status: event.status,
        imageUrl: event.imageUrl,
        sold,
        checkedIn,
      };
    }),
  );
  return events;
}

export async function organizerOverview(user: AuthUser) {
  const events = await prisma.event.findMany({
    where: { organizerId: user.id },
    include: { ticketTypes: true },
  });
  const eventIds = events.map((e) => e.id);
  const [revenue, payments, bookings, checkedIn] = await Promise.all([
    prisma.payment.aggregate({
      where: { booking: { eventId: { in: eventIds } }, status: 'SUCCESS' },
      _sum: { amount: true },
    }),
    prisma.payment.count({
      where: { booking: { eventId: { in: eventIds } }, status: 'SUCCESS' },
    }),
    prisma.booking.count({ where: { eventId: { in: eventIds }, status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { ticket: { booking: { eventId: { in: eventIds } } } } }),
  ]);
  const ticketsSold = events.reduce((s, e) => s + e.ticketTypes.reduce((a, t) => a + t.sold, 0), 0);
  const capacity = events.reduce((s, e) => s + e.capacity, 0);
  const upcoming = events
    .filter((e) => e.startAt > new Date() && e.status === 'PUBLISHED')
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      title: e.title,
      startAt: e.startAt,
      location: e.location,
      imageUrl: e.imageUrl,
      sold: e.ticketTypes.reduce((a, t) => a + t.sold, 0),
      capacity: e.capacity,
    }));
  return {
    events: events.length,
    published: events.filter((e) => e.status === 'PUBLISHED').length,
    drafts: events.filter((e) => e.status === 'DRAFT').length,
    pendingApproval: events.filter((e) => e.status === 'PENDING_APPROVAL').length,
    ticketsSold,
    revenue: revenue._sum.amount ?? 0,
    payments,
    bookings,
    checkedIn,
    capacity,
    occupancyPercent: capacity ? Math.round((ticketsSold / capacity) * 100) : 0,
    upcoming,
  };
}
