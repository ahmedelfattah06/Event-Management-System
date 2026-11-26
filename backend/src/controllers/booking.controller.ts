import { asyncHandler } from '../lib/errors';
import * as bookingService from '../services/booking.service';
import { bookingSchema } from '../validation/schemas';

export const create = asyncHandler(async (req, res) => {
  const input = bookingSchema.parse(req.body);
  res.status(201).json({ booking: await bookingService.createBooking(req.user!, input) });
});

export const mine = asyncHandler(async (req, res) => {
  res.json({ bookings: await bookingService.listMyBookings(req.user!.id) });
});

export const detail = asyncHandler(async (req, res) => {
  res.json({ booking: await bookingService.getBooking(req.params.id, req.user!) });
});

export const cancel = asyncHandler(async (req, res) => {
  res.json(await bookingService.cancelBooking(req.params.id, req.user!));
});
