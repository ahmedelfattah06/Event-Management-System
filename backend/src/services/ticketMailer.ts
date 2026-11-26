import QRCode from 'qrcode';
import { prisma } from '../lib/prisma';
import { generateTicketPdf } from '../lib/pdf';
import { bookingConfirmationEmail, cancellationEmail, sendMail } from '../lib/mailer';

const qrImage = (token: string) =>
  QRCode.toDataURL(token, {
    margin: 1,
    width: 360,
    color: { dark: '#15173B', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });

/** Sends the confirmation email with one PDF per ticket attached (up to 3). */
export async function sendTicketEmails(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: { include: { organizer: { select: { name: true, organizationName: true } } } },
      items: { include: { ticketType: true } },
      tickets: { include: { ticketType: true } },
      user: true,
    },
  });
  if (!booking || booking.tickets.length === 0) return;

  const attachments: { filename: string; content: Buffer; contentType: string }[] = [];
  for (const ticket of booking.tickets.slice(0, 3)) {
    const qrDataUrl = await qrImage(ticket.qrToken);
    const pdf = await generateTicketPdf({
      ticketCode: ticket.ticketCode,
      holderName: ticket.holderName,
      qrDataUrl,
      eventTitle: booking.event.title,
      eventLocation: booking.event.location,
      startAt: booking.event.startAt,
      ticketType: ticket.ticketType.name,
      price: ticket.ticketType.price,
      organizerName: booking.event.organizer.organizationName || booking.event.organizer.name,
      bookingId: booking.id,
    });
    attachments.push({
      filename: `${ticket.ticketCode}.pdf`,
      content: pdf,
      contentType: 'application/pdf',
    });
  }

  await sendMail({
    to: booking.user.email,
    subject: `Your tickets: ${booking.event.title}`,
    html: bookingConfirmationEmail({
      name: booking.user.name,
      eventTitle: booking.event.title,
      startAt: booking.event.startAt,
      location: booking.event.location,
      bookingId: booking.id,
      total: booking.totalAmount,
      ticketCount: booking.tickets.length,
    }),
    attachments,
  });
}

export async function sendCancellationEmail(opts: {
  to: string;
  name: string;
  eventTitle: string;
  amount: number;
  refunded: boolean;
}) {
  await sendMail({
    to: opts.to,
    subject: `Booking cancelled: ${opts.eventTitle}`,
    html: cancellationEmail({
      name: opts.name,
      eventTitle: opts.eventTitle,
      amount: opts.amount,
      refunded: opts.refunded,
    }),
  });
}
