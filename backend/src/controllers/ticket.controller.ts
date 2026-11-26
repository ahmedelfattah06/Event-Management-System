import { asyncHandler } from '../lib/errors';
import * as ticketService from '../services/ticket.service';

export const mine = asyncHandler(async (req, res) => {
  res.json({ tickets: await ticketService.listMyTickets(req.user!.id) });
});

export const detail = asyncHandler(async (req, res) => {
  res.json({ ticket: await ticketService.getTicket(req.params.id, req.user!) });
});

export const pdf = asyncHandler(async (req, res) => {
  const buffer = await ticketService.ticketPdf(req.params.id, req.user!);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="EMS-ticket-${req.params.id.slice(0, 8)}.pdf"`);
  res.send(buffer);
});

export const ics = asyncHandler(async (req, res) => {
  const ics = await ticketService.ticketIcs(req.params.id, req.user!);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="EMS-event-${req.params.id.slice(0, 8)}.ics"`);
  res.send(ics);
});
