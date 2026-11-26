import { randomCode } from '../lib/security';
import { prisma } from '../lib/prisma';
import { AppError, badRequest, forbidden, notFound } from '../lib/errors';
import { notify } from '../lib/notify';
import type { AuthUser } from '../middleware/auth';
import type { z } from 'zod';
import type { paymentSchema } from '../validation/schemas';
import {
  expireBooking,
  expireOverdueBookings,
  getBooking,
  issueTickets,
  runTx,
} from './booking.service';
import { sendTicketEmails } from './ticketMailer';

const txRef = () => `TXN-${Date.now().toString(36).toUpperCase()}-${randomCode(8)}`;

export async function checkout(authUser: AuthUser, input: z.infer<typeof paymentSchema>) {
  await expireOverdueBookings();

  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      event: true,
      items: true,
      payment: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
  if (!booking) throw notFound('Booking not found.');
  if (booking.userId !== authUser.id) throw forbidden('This booking belongs to someone else.');

  if (booking.status === 'CONFIRMED') {
    return { status: 'SUCCESS' as const, booking: await getBooking(booking.id, authUser) };
  }
  if (booking.status === 'CANCELLED') {
    throw badRequest('BOOKING_CANCELLED', 'This booking was cancelled.');
  }
  if (booking.status === 'EXPIRED' || booking.expiresAt < new Date()) {
    await expireBooking(booking.id);
    throw new AppError(
      410,
      'BOOKING_EXPIRED',
      'The 10-minute hold expired. Pick your tickets again.',
    );
  }
  if (booking.status !== 'PENDING') {
    throw badRequest('BOOKING_NOT_PAYABLE', 'This booking cannot be paid.');
  }

  const last4 = input.cardNumber.slice(-4);
  const declined = input.cardNumber === '4000000000000002';

  if (declined) {
    await prisma.payment.upsert({
      where: { bookingId: booking.id },
      create: {
        bookingId: booking.id,
        amount: booking.totalAmount,
        method: 'CARD',
        last4,
        status: 'FAILED',
        transactionRef: txRef(),
      },
      update: { status: 'FAILED', last4, transactionRef: txRef(), paidAt: new Date() },
    });
    throw new AppError(
      402,
      'CARD_DECLINED',
      'The card was declined. Try another card — the hold stays open for 10 minutes.',
      { status: 'FAILED', last4 },
    );
  }

  await runTx(async (tx) => {
    const fresh = await tx.booking.findUnique({ where: { id: booking.id }, include: { items: true } });
    if (!fresh || fresh.status !== 'PENDING') {
      throw badRequest('BOOKING_NOT_PAYABLE', 'This booking is no longer payable.');
    }
    if (fresh.expiresAt < new Date()) {
      throw new AppError(410, 'BOOKING_EXPIRED', 'The 10-minute hold expired. Pick your tickets again.');
    }

    await tx.payment.upsert({
      where: { bookingId: booking.id },
      create: {
        bookingId: booking.id,
        amount: fresh.totalAmount,
        method: 'CARD',
        last4,
        status: 'SUCCESS',
        transactionRef: txRef(),
      },
      update: { status: 'SUCCESS', last4, transactionRef: txRef(), paidAt: new Date() },
    });

    for (const item of fresh.items) {
      await tx.ticketType.updateMany({
        where: { id: item.ticketTypeId, held: { gte: item.quantity } },
        data: { held: { decrement: item.quantity }, sold: { increment: item.quantity } },
      });
    }

    await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });

    await issueTickets(tx, {
      bookingId: booking.id,
      eventId: fresh.eventId,
      holderName: booking.user.name,
      items: fresh.items.map((i) => ({ ticketTypeId: i.ticketTypeId, quantity: i.quantity })),
    });
  });

  await notify(
    authUser.id,
    'PAYMENT_SUCCESS',
    `Payment received. Your tickets for "${booking.event.title}" are ready.`,
    '/tickets',
  );
  sendTicketEmails(booking.id).catch((e) => console.error('[mail] ticket email failed', e));

  return { status: 'SUCCESS' as const, booking: await getBooking(booking.id, authUser) };
}
