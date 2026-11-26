import { asyncHandler } from '../lib/errors';
import * as checkinService from '../services/checkin.service';
import { checkinSchema, manualCheckinSchema } from '../validation/schemas';

export const scan = asyncHandler(async (req, res) => {
  const input = checkinSchema.parse(req.body);
  res.json(await checkinService.checkin(req.user!, input));
});

export const manual = asyncHandler(async (req, res) => {
  const input = manualCheckinSchema.parse(req.body);
  res.json(await checkinService.manualCheckin(req.user!, input));
});
