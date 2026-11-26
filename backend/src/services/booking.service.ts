import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createQrToken, randomCode } from '../lib/security';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { notify } from '../lib/notify';
import type { AuthUser } from '../middleware/auth';
import type { z } from 'zod';
import type { bookingSchema } from '../validation/schemas';

const HOLD_MINUTES = 10;

export type Tx = Prisma.TransactionClient;

const retryable = (err: unknown) => {
  const msg = String((err as Error)?.message ?? '');
  return (
    msg.includes('SQLITE_BUSY') ||
    msg.includes('database is locked') ||
    msg.includes('write conflict') ||
    msg.includes('deadlock') ||
    msg.includes('P2028') ||
    msg.includes('P2034')
  );
};

export async function runTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await prisma.$transaction(fn, { maxWait: 15000, timeout: 30000 });
    } catch (err) {
      if (retryable(err) && attempt < 5) {
        await new Promise((r) => setTimeout(r, 30 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw new Error('Transaction retry limit reached');
}

export const bookingInclude = {
  event: {
    include: {
      organizer: { select: { id: true, name: true, organizationName: true } },
    },
  },
  items: { include: { ticketType: true } },
  tickets: { include: { ticketType: true, attendance: true } },
  payment: true,
} satisfies Prisma.BookingInclude;

export type BookingFull = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export async function issueTickets(
  tx: Tx,
  opts: {
    bookingId: string;
    eventId: string;
    holderName: string;
    items: { ticketTypeId: string; quantity: number }[];
  },
) {
  const rows: Prisma.TicketCreateManyInput[] = [];
  for (const item of opts.items) {
    for (let i = 0; i < item.quantity; i++) {
      const id = randomUUID();
      rows.push({
        id,
        bookingId: opts.bookingId,
        ticketTypeId: item.ticketTypeId,
        ticketCode: `EMS-${opts.eventId}-${randomCode(6)}`,
        qrToken: createQrToken(id),
        holderName: opts.holderName,
        status: 'VALID',
      });
    }
  }
  await tx.ticket.createMany({ data: rows });
  return rows;
}

/** Expires a single pending booking and releases its holds. Safe to call repeatedly. */
export async function expireBooking(bookingId: string) {
  return runTx(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { items: true } });
    if (!booking || booking.status !== 'PENDING') return false;
    if (booking.expiresAt >= new Date()) return false;
    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
    if (updated.count === 0) return false;
    for (const item of booking.items) {
      await tx.ticketType.updateMany({
        where: { id: item.ticketTypeId, held: { gte: item.quantity } },
        data: { held: { decrement: item.quantity } },
      });
    }
    return true;
  });
}

/** Cron + lazy expiration: every overdue PENDING booking becomes EXPIRED and stock is released. */
export async function expireOverdueBookings() {
  const overdue = await prisma.booking.findMany({
    where: { status: 'PENDING', expiresAt: { lt: new Date() } },
    select: { id: true },
    take: 200,
  });
  let expired = 0;
  for (const b of overdue) {
    if (await expireBooking(b.id)) expired++;
  }
  return expired;
}

export async function createBooking(authUser: AuthUser, input: z.infer<typeof bookingSchema>) {
  await expireOverdueBookings();

  const merged = new Map<string, number>();
  for (const item of input.items) {
    merged.set(item.ticketTypeId, (merged.get(item.ticketTypeId) ?? 0) + item.quantity);
  }
  const items = [...merged.entries()].map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));

  const result = await runTx(async (tx) => {
    const event = await tx.event.findUnique({
      where: { id: input.eventId },
      include: { ticketTypes: true },
    });
    if (!event) throw notFound('Event not found.');
    if (event.status !== 'PUBLISHED') {
      throw badRequest('EVENT_NOT_ON_SALE', 'This event is not on sale.');
    }
    const now = new Date();
    if (event.startAt <= now) throw badRequest('EVENT_STARTED', 'This event has already started.');

    const holder = await tx.user.findUnique({ where: { id: authUser.id } });
    if (!holder) throw notFound('Account not found.');
    let total = 0;
    const priced: { ticketTypeId: string; quantity: number; unitPrice: number }[] = [];

    for (const item of items) {
      const type = event.ticketTypes.find((t) => t.id === item.ticketTypeId);
      if (!type) throw badRequest('UNKNOWN_TICKET_TYPE', 'One of the ticket types no longer exists.');
      if (item.quantity > type.maxPerOrder) {
        throw badRequest(
          'MAX_PER_ORDER',
          `You can book up to ${type.maxPerOrder} of ${type.name} in one order.`,
        );
      }
      if (now < type.saleStart) {
        throw badRequest('SALE_NOT_STARTED', `Sales for ${type.name} have not started yet.`);
      }
      if (now > type.saleEnd) {
        throw badRequest('SALE_ENDED', `Sales for ${type.name} have ended.`);
      }

      // Conditional stock update: the row only changes when enough tickets remain.
      const affected = await tx.$executeRaw`
        UPDATE "TicketType"
        SET "held" = "held" + ${item.quantity}
        WHERE "id" = ${type.id} AND ("quantity" - "sold" - "held") >= ${item.quantity}
      `;
      if (affected !== 1) {
        throw conflict(
          'SOLD_OUT',
          `Not enough ${type.name} tickets remain. Choose a smaller quantity.`,
          { ticketTypeId: type.id, available: Math.max(0, type.quantity - type.sold - type.held) },
        );
      }
      total += type.price * item.quantity;
      priced.push({ ...item, unitPrice: type.price });
    }

    const booking = await tx.booking.create({
      data: {
        userId: holder.id,
        eventId: event.id,
        totalAmount: total,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + HOLD_MINUTES * 60 * 1000),
        items: {
          create: priced.map((p) => ({
            ticketTypeId: p.ticketTypeId,
            quantity: p.quantity,
            unitPrice: p.unitPrice,
          })),
        },
      },
    });

    if (total === 0) {
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });
      for (const item of priced) {
        await tx.ticketType.updateMany({
          where: { id: item.ticketTypeId, held: { gte: item.quantity } },
          data: { held: { decrement: item.quantity }, sold: { increment: item.quantity } },
        });
      }
      await issueTickets(tx, {
        bookingId: booking.id,
        eventId: event.id,
        holderName: holder.name,
        items: priced,
      });
    }

    return { bookingId: booking.id, total, free: total === 0 };
  });

  if (result.free) {
    await notify(authUser.id, 'BOOKING_CONFIRMED', 'Your free tickets are ready.', '/tickets');
    const { sendTicketEmails } = await import('./ticketMailer');
    sendTicketEmails(result.bookingId).catch((e) => console.error('[mail] free ticket failed', e));
  }

  return getBooking(result.bookingId, authUser);
}

export async function listMyBookings(userId: string) {
  await expireOverdueBookings();
  return prisma.booking.findMany({
    where: { userId },
    include: bookingInclude,
    orderBy: { createdAt: 'desc' },
  });
}

export async function getBooking(bookingId: string, user: AuthUser) {
  let booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { ...bookingInclude, user: { select: { id: true, name: true, email: true } } },
  });
  if (!booking) throw notFound('Booking not found.');
  if (booking.userId !== user.id && user.role !== 'ADMIN' && booking.event.organizerId !== user.id) {
    throw forbidden('This booking belongs to someone else.');
  }
  if (booking.status === 'PENDING' && booking.expiresAt < new Date()) {
    await expireBooking(booking.id);
    booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { ...bookingInclude, user: { select: { id: true, name: true, email: true } } },
    });
    if (!booking) throw notFound('Booking not found.');
  }
  return booking;
}

export async function cancelBooking(bookingId: string, user: AuthUser) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: true,
      items: true,
      tickets: true,
      payment: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
  if (!booking) throw notFound('Booking not found.');
  if (booking.userId !== user.id) throw forbidden('This booking belongs to someone else.');
  if (booking.status === 'CANCELLED') return { cancelled: true, refunded: false };
  if (booking.status === 'EXPIRED') {
    throw badRequest('BOOKING_EXPIRED', 'This hold already expired.');
  }

  if (booking.status === 'PENDING') {
    await runTx(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id: bookingId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      if (changed.count === 0) return;
      for (const item of booking.items) {
        await tx.ticketType.updateMany({
          where: { id: item.ticketTypeId, held: { gte: item.quantity } },
          data: { held: { decrement: item.quantity } },
        });
      }
    });
    return { cancelled: true, refunded: false };
  }

  if (booking.status !== 'CONFIRMED') {
    throw badRequest('NOT_CANCELLABLE', 'This booking cannot be cancelled.');
  }

  const deadline = new Date(
    booking.event.startAt.getTime() - booking.event.refundDeadlineHours * 60 * 60 * 1000,
  );
  if (!booking.event.refundable) {
    throw badRequest('NOT_REFUNDABLE', 'This event does not allow refunds.');
  }
  if (new Date() >= deadline) {
    throw badRequest(
      'REFUND_WINDOW_CLOSED',
      `Refunds closed ${booking.event.refundDeadlineHours} hours before the event.`,
    );
  }

  const refunded = Boolean(booking.payment && booking.payment.status === 'SUCCESS');

  await runTx(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: bookingId, status: 'CONFIRMED' },
      data: { status: 'CANCELLED' },
    });
    if (changed.count === 0) return;
    await tx.ticket.updateMany({ where: { bookingId }, data: { status: 'CANCELLED' } });
    for (const item of booking.items) {
      await tx.ticketType.updateMany({
        where: { id: item.ticketTypeId, sold: { gte: item.quantity } },
        data: { sold: { decrement: item.quantity } },
      });
    }
    if (refunded) {
      await tx.payment.update({ where: { id: booking.payment!.id }, data: { status: 'REFUNDED' } });
    }
  });

  await notify(
    user.id,
    'BOOKING_CANCELLED',
    refunded
      ? `Booking cancelled. EGP ${booking.totalAmount.toLocaleString('en-EG')} is being refunded.`
      : 'Booking cancelled.',
    '/tickets',
  );
  const { sendCancellationEmail } = await import('./ticketMailer');
  sendCancellationEmail({
    to: booking.user.email,
    name: booking.user.name,
    eventTitle: booking.event.title,
    amount: booking.totalAmount,
    refunded,
  }).catch((e) => console.error('[mail] cancel failed', e));

  return { cancelled: true, refunded };
}
