import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';
import { verifyQrToken } from '../lib/security';
import type { AuthUser } from '../middleware/auth';
import { runTx } from './booking.service';

export type CheckinCode =
  | 'GRANTED'
  | 'ALREADY_USED'
  | 'INVALID'
  | 'WRONG_EVENT'
  | 'CANCELLED'
  | 'EVENT_NOT_ACTIVE';

export interface CheckinResult {
  code: CheckinCode;
  message: string;
  holderName?: string;
  ticketType?: string;
  ticketCode?: string;
  checkedInAt?: Date;
}

async function assertEventPermission(eventId: string, user: AuthUser) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw notFound('Event not found.');
  if (user.role === 'ADMIN' || event.organizerId === user.id) return event;
  const assignment = await prisma.eventStaff.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
  });
  if (!assignment) throw forbidden('You are not assigned to this event gate.');
  return event;
}

const ticketQuery = {
  include: {
    ticketType: true,
    attendance: true,
    booking: { include: { user: { select: { id: true, name: true, email: true } } } },
  },
} as const;

async function performCheckin(
  ticketId: string,
  eventId: string,
  staffId: string,
  method: 'QR' | 'MANUAL',
): Promise<CheckinResult> {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, ...ticketQuery });
  if (!ticket) return { code: 'INVALID', message: 'This ticket does not exist.' };
  if (ticket.booking.eventId !== eventId) {
    return {
      code: 'WRONG_EVENT',
      message: 'This ticket belongs to a different event.',
      holderName: ticket.holderName,
      ticketType: ticket.ticketType.name,
      ticketCode: ticket.ticketCode,
    };
  }
  if (ticket.status === 'CANCELLED') {
    return {
      code: 'CANCELLED',
      message: 'This ticket was cancelled.',
      holderName: ticket.holderName,
      ticketType: ticket.ticketType.name,
      ticketCode: ticket.ticketCode,
    };
  }
  if (ticket.status === 'USED' || ticket.attendance) {
    return {
      code: 'ALREADY_USED',
      message: 'This ticket has already entered.',
      holderName: ticket.holderName,
      ticketType: ticket.ticketType.name,
      ticketCode: ticket.ticketCode,
      checkedInAt: ticket.attendance?.checkInTime,
    };
  }
  if (ticket.status !== 'VALID') {
    return {
      code: 'INVALID',
      message: 'This ticket cannot be used.',
      holderName: ticket.holderName,
      ticketCode: ticket.ticketCode,
    };
  }

  const granted = await runTx(async (tx) => {
    const updated = await tx.ticket.updateMany({
      where: { id: ticket.id, status: 'VALID' },
      data: { status: 'USED' },
    });
    if (updated.count === 0) return false;
    await tx.attendance.create({
      data: { ticketId: ticket.id, staffId, method },
    });
    return true;
  });

  if (!granted) {
    const fresh = await prisma.ticket.findUnique({ where: { id: ticket.id }, ...ticketQuery });
    return {
      code: 'ALREADY_USED',
      message: 'This ticket has already entered.',
      holderName: ticket.holderName,
      ticketType: ticket.ticketType.name,
      ticketCode: ticket.ticketCode,
      checkedInAt: fresh?.attendance?.checkInTime,
    };
  }

  return {
    code: 'GRANTED',
    message: `Welcome, ${ticket.holderName}.`,
    holderName: ticket.holderName,
    ticketType: ticket.ticketType.name,
    ticketCode: ticket.ticketCode,
  };
}

export async function checkin(user: AuthUser, input: { qrToken: string; eventId: string }) {
  const event = await assertEventPermission(input.eventId, user);
  if (event.status !== 'PUBLISHED') {
    return { code: 'EVENT_NOT_ACTIVE' as const, message: 'This event is not open for entry.' };
  }
  const ticketId = verifyQrToken(input.qrToken);
  if (!ticketId) return { code: 'INVALID' as const, message: 'This QR code is not a valid EMS ticket.' };
  return performCheckin(ticketId, event.id, user.id, 'QR');
}

export async function manualCheckin(
  user: AuthUser,
  input: { ticketCode?: string; email?: string; eventId: string },
) {
  const event = await assertEventPermission(input.eventId, user);
  if (event.status !== 'PUBLISHED') {
    return { code: 'EVENT_NOT_ACTIVE' as const, message: 'This event is not open for entry.' };
  }

  let ticketId: string | undefined;

  if (input.ticketCode) {
    // Ticket codes embed the (lowercase) event id, so a plain uppercase lookup
    // misses them. Try the code as typed, fully upper-cased, and the canonical
    // form rebuilt from this event's id plus the typed suffix.
    const raw = input.ticketCode.trim();
    const candidates = new Set([raw, raw.toUpperCase()]);
    const suffix = /-([A-Za-z0-9]{6})$/.exec(raw);
    if (suffix) candidates.add(`EMS-${event.id}-${suffix[1].toUpperCase()}`);
    const ticket = await prisma.ticket.findFirst({
      where: { ticketCode: { in: [...candidates] } },
      select: { id: true },
    });
    ticketId = ticket?.id;
  } else if (input.email) {
    const tickets = await prisma.ticket.findMany({
      where: {
        booking: { eventId: event.id, user: { email: input.email } },
      },
      orderBy: { issuedAt: 'asc' },
      select: { id: true, status: true },
    });
    const valid = tickets.find((t) => t.status === 'VALID');
    ticketId = (valid ?? tickets[0])?.id;
  }

  if (!ticketId) return { code: 'INVALID' as const, message: 'No matching ticket found for this event.' };
  return performCheckin(ticketId, event.id, user.id, 'MANUAL');
}
