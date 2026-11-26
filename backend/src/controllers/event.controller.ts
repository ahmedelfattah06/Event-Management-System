import { asyncHandler, badRequest } from '../lib/errors';
import * as eventService from '../services/event.service';
import { env } from '../lib/env';
import {
  eventSchema,
  eventUpdateSchema,
  eventsQuerySchema,
  staffSchema,
  ticketTypeSchema,
  ticketTypeUpdateSchema,
} from '../validation/schemas';

export const list = asyncHandler(async (req, res) => {
  const query = eventsQuerySchema.parse(req.query);
  res.json(await eventService.listPublicEvents(query));
});

export const detail = asyncHandler(async (req, res) => {
  res.json({ event: await eventService.getPublicEvent(req.params.id) });
});

export const organizerEvents = asyncHandler(async (req, res) => {
  res.json({ events: await eventService.getOrganizerEvents(req.user!) });
});

export const organizerOverview = asyncHandler(async (req, res) => {
  res.json(await eventService.organizerOverview(req.user!));
});

export const managedDetail = asyncHandler(async (req, res) => {
  res.json({ event: await eventService.getEventForManager(req.params.id, req.user!) });
});

export const create = asyncHandler(async (req, res) => {
  const input = eventSchema.parse(req.body);
  res.status(201).json({ event: await eventService.createEvent(req.user!, input) });
});

export const update = asyncHandler(async (req, res) => {
  const input = eventUpdateSchema.parse(req.body);
  res.json({ event: await eventService.updateEvent(req.params.id, req.user!, input) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json(await eventService.deleteEvent(req.params.id, req.user!));
});

export const publish = asyncHandler(async (req, res) => {
  res.json({ event: await eventService.publishEvent(req.params.id, req.user!) });
});

export const cancel = asyncHandler(async (req, res) => {
  res.json(await eventService.cancelEvent(req.params.id, req.user!));
});

export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('NO_FILE', 'Choose an image to upload.');
  const imageUrl = `${env.backendUrl}/uploads/${req.file.filename}`;
  const event = await eventService.updateEvent(req.params.id, req.user!, { imageUrl });
  res.json({ imageUrl, event });
});

export const listTicketTypes = asyncHandler(async (req, res) => {
  const event = await eventService.getEventForManager(req.params.id, req.user!);
  res.json({ ticketTypes: event.ticketTypes });
});

export const addTicketType = asyncHandler(async (req, res) => {
  const input = ticketTypeSchema.parse(req.body);
  res.status(201).json({ ticketType: await eventService.addTicketType(req.params.id, req.user!, input) });
});

export const updateTicketType = asyncHandler(async (req, res) => {
  const input = ticketTypeUpdateSchema.parse(req.body);
  res.json({
    ticketType: await eventService.updateTicketType(
      req.params.id,
      req.params.ticketTypeId,
      req.user!,
      input,
    ),
  });
});

export const deleteTicketType = asyncHandler(async (req, res) => {
  res.json(
    await eventService.deleteTicketType(req.params.id, req.params.ticketTypeId, req.user!),
  );
});

export const listStaff = asyncHandler(async (req, res) => {
  res.json({ staff: await eventService.listStaff(req.params.id, req.user!) });
});

export const addStaff = asyncHandler(async (req, res) => {
  const input = staffSchema.parse(req.body);
  res.status(201).json({ staff: await eventService.addStaff(req.params.id, req.user!, input.email) });
});

export const removeStaff = asyncHandler(async (req, res) => {
  res.json(await eventService.removeStaff(req.params.id, req.params.userId, req.user!));
});

export const staffEvents = asyncHandler(async (req, res) => {
  res.json({ events: await eventService.staffEvents(req.user!) });
});
