import { asyncHandler } from '../lib/errors';
import * as dashboardService from '../services/dashboard.service';
import { attendeesQuerySchema } from '../validation/schemas';

export const dashboard = asyncHandler(async (req, res) => {
  res.json(await dashboardService.eventDashboard(req.params.id, req.user!));
});

export const attendees = asyncHandler(async (req, res) => {
  const query = attendeesQuerySchema.parse(req.query);
  res.json(await dashboardService.attendees(req.params.id, req.user!, query));
});

export const exportCsv = asyncHandler(async (req, res) => {
  const { csv, filename } = await dashboardService.attendeesCsv(req.params.id, req.user!);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});
