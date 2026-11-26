import QRCode from 'qrcode';
import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';
import { generateTicketPdf } from '../lib/pdf';
import { generateIcs } from '../lib/ics';
import type { AuthUser } from '../middleware/auth';

export const ticketInclude = {
  ticketType: true,
  attendance: true,
  booking: {
    include: {
      event: { include: { organizer: { select: { name: true, organizationName: true } } } },
      user: { select: { id: true, name: true, email: true } },
    },
  },
};

const qrImage = (token: string) =>
  QRCode.toDataURL(token, {
    margin: 1,
    width: 420,
    color: { dark: '#15173B', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });

export async function listMyTickets(userId: string) {
  return prisma.ticket.findMany({
    where: { booking: { userId } },
    include: ticketInclude,
    orderBy: { issuedAt: 'desc' },
  });
}

async function ownedTicket(ticketId: string, user: AuthUser) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, include: ticketInclude });
  if (!ticket) throw notFound('Ticket not found.');
  const isOwner = ticket.booking.userId === user.id;
  const isOrganizer = ticket.booking.event.organizerId === user.id;
  if (!isOwner && !isOrganizer && user.role !== 'ADMIN') {
    throw forbidden('This ticket belongs to someone else.');
  }
  return ticket;
}

export async function getTicket(ticketId: string, user: AuthUser) {
  const ticket = await ownedTicket(ticketId, user);
  return { ...ticket, qrDataUrl: await qrImage(ticket.qrToken) };
}

export async function ticketPdf(ticketId: string, user: AuthUser) {
  const ticket = await ownedTicket(ticketId, user);
  return generateTicketPdf({
    ticketCode: ticket.ticketCode,
    holderName: ticket.holderName,
    qrDataUrl: await qrImage(ticket.qrToken),
    eventTitle: ticket.booking.event.title,
    eventLocation: ticket.booking.event.location,
    startAt: ticket.booking.event.startAt,
    ticketType: ticket.ticketType.name,
    price: ticket.ticketType.price,
    organizerName:
      ticket.booking.event.organizer.organizationName || ticket.booking.event.organizer.name,
    bookingId: ticket.bookingId,
  });
}

export async function ticketIcs(ticketId: string, user: AuthUser) {
  const ticket = await ownedTicket(ticketId, user);
  return generateIcs({
    ticketCode: ticket.ticketCode,
    eventTitle: ticket.booking.event.title,
    description: ticket.booking.event.description,
    location: ticket.booking.event.location,
    startAt: ticket.booking.event.startAt,
    endAt: ticket.booking.event.endAt,
    organizerName:
      ticket.booking.event.organizer.organizationName || ticket.booking.event.organizer.name,
  });
}
