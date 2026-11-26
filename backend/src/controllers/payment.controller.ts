import { asyncHandler } from '../lib/errors';
import * as paymentService from '../services/payment.service';
import { paymentSchema } from '../validation/schemas';

export const checkout = asyncHandler(async (req, res) => {
  const input = paymentSchema.parse(req.body);
  res.json(await paymentService.checkout(req.user!, input));
});
