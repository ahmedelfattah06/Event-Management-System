import { asyncHandler } from '../lib/errors';
import * as authService from '../services/auth.service';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateMeSchema,
} from '../validation/schemas';

export const register = asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  res.status(201).json(await authService.register(input));
});

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  res.json(await authService.login(input));
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: await authService.getMe(req.user!.id) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const input = updateMeSchema.parse(req.body);
  res.json({ user: await authService.updateMe(req.user!.id, input) });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const input = forgotPasswordSchema.parse(req.body);
  res.json(await authService.forgotPassword(input.email));
});

export const resetPassword = asyncHandler(async (req, res) => {
  const input = resetPasswordSchema.parse(req.body);
  res.json(await authService.resetPassword(input));
});
