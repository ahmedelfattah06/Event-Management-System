import { asyncHandler } from '../lib/errors';
import * as notificationService from '../services/notification.service';

export const list = asyncHandler(async (req, res) => {
  res.json(await notificationService.listNotifications(req.user!.id));
});

export const read = asyncHandler(async (req, res) => {
  res.json(await notificationService.markRead(req.user!.id, req.params.id));
});

export const readAll = asyncHandler(async (req, res) => {
  res.json(await notificationService.markAllRead(req.user!.id));
});
