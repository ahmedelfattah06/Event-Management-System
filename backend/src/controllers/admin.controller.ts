import { asyncHandler } from '../lib/errors';
import * as adminService from '../services/admin.service';
import { adminUpdateUserSchema } from '../validation/schemas';

export const users = asyncHandler(async (req, res) => {
  res.json({
    users: await adminService.listUsers({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
    }),
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const input = adminUpdateUserSchema.parse(req.body);
  res.json({ user: await adminService.updateUser(req.user!, req.params.id, input) });
});

export const pendingOrganizers = asyncHandler(async (_req, res) => {
  res.json({ organizers: await adminService.listPendingOrganizers() });
});

export const events = asyncHandler(async (req, res) => {
  res.json({
    events: await adminService.listAllEvents({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    }),
  });
});

export const approve = asyncHandler(async (req, res) => {
  res.json({ event: await adminService.approveEvent(req.params.id, req.user!) });
});

export const unpublish = asyncHandler(async (req, res) => {
  res.json({ event: await adminService.unpublishEvent(req.params.id, req.user!) });
});

export const stats = asyncHandler(async (_req, res) => {
  res.json(await adminService.adminStats());
});
