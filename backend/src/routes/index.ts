import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { upload } from '../middleware/upload';
import * as auth from '../controllers/auth.controller';
import * as events from '../controllers/event.controller';
import * as bookings from '../controllers/booking.controller';
import * as payments from '../controllers/payment.controller';
import * as tickets from '../controllers/ticket.controller';
import * as checkin from '../controllers/checkin.controller';
import * as dashboard from '../controllers/dashboard.controller';
import * as admin from '../controllers/admin.controller';
import * as notifications from '../controllers/notification.controller';

const router = Router();

// ---- auth ----
const authRouter = Router();
authRouter.post('/register', auth.register);
authRouter.post('/login', auth.login);
authRouter.get('/me', authenticate, auth.me);
authRouter.patch('/me', authenticate, auth.updateMe);
authRouter.post('/forgot-password', auth.forgotPassword);
authRouter.post('/reset-password', auth.resetPassword);
router.use('/auth', authRouter);

// ---- public events ----
const publicEvents = Router();
publicEvents.get('/', events.list);
publicEvents.get('/:id', events.detail);
router.use('/events', publicEvents);

// ---- organizer events, ticket types, staff, dashboard ----
const organizerRouter = Router();
organizerRouter.use(authenticate, requireRole('ORGANIZER', 'ADMIN'));
organizerRouter.get('/events', events.organizerEvents);
organizerRouter.get('/overview', events.organizerOverview);
router.use('/organizer', organizerRouter);

const eventRouter = Router();
eventRouter.use(authenticate);
eventRouter.post('/', requireRole('ORGANIZER', 'ADMIN'), events.create);
eventRouter.get('/:id/manage', requireRole('ORGANIZER', 'ADMIN'), events.managedDetail);
eventRouter.patch('/:id', requireRole('ORGANIZER', 'ADMIN'), events.update);
eventRouter.delete('/:id', requireRole('ORGANIZER', 'ADMIN'), events.remove);
eventRouter.post('/:id/publish', requireRole('ORGANIZER', 'ADMIN'), events.publish);
eventRouter.post('/:id/cancel', requireRole('ORGANIZER', 'ADMIN'), events.cancel);
eventRouter.post(
  '/:id/image',
  requireRole('ORGANIZER', 'ADMIN'),
  upload.single('image'),
  events.uploadImage,
);
eventRouter.get('/:id/ticket-types', requireRole('ORGANIZER', 'ADMIN'), events.listTicketTypes);
eventRouter.post('/:id/ticket-types', requireRole('ORGANIZER', 'ADMIN'), events.addTicketType);
eventRouter.patch(
  '/:id/ticket-types/:ticketTypeId',
  requireRole('ORGANIZER', 'ADMIN'),
  events.updateTicketType,
);
eventRouter.delete(
  '/:id/ticket-types/:ticketTypeId',
  requireRole('ORGANIZER', 'ADMIN'),
  events.deleteTicketType,
);
eventRouter.get('/:id/staff', requireRole('ORGANIZER', 'ADMIN'), events.listStaff);
eventRouter.post('/:id/staff', requireRole('ORGANIZER', 'ADMIN'), events.addStaff);
eventRouter.delete('/:id/staff/:userId', requireRole('ORGANIZER', 'ADMIN'), events.removeStaff);
eventRouter.get('/:id/dashboard', requireRole('ORGANIZER', 'ADMIN'), dashboard.dashboard);
eventRouter.get('/:id/attendees', requireRole('ORGANIZER', 'ADMIN'), dashboard.attendees);
eventRouter.get(
  '/:id/attendees/export.csv',
  requireRole('ORGANIZER', 'ADMIN'),
  dashboard.exportCsv,
);
router.use('/events', eventRouter);

// ---- bookings ----
const bookingRouter = Router();
bookingRouter.use(authenticate, requireRole('ATTENDEE', 'ORGANIZER', 'ADMIN'));
bookingRouter.post('/', bookings.create);
bookingRouter.get('/mine', bookings.mine);
bookingRouter.get('/:id', bookings.detail);
bookingRouter.post('/:id/cancel', bookings.cancel);
router.use('/bookings', bookingRouter);

// ---- payments ----
const paymentRouter = Router();
paymentRouter.use(authenticate, requireRole('ATTENDEE', 'ORGANIZER', 'ADMIN'));
paymentRouter.post('/checkout', payments.checkout);
router.use('/payments', paymentRouter);

// ---- tickets ----
const ticketRouter = Router();
ticketRouter.use(authenticate);
ticketRouter.get('/mine', tickets.mine);
ticketRouter.get('/:id/pdf', tickets.pdf);
ticketRouter.get('/:id/calendar.ics', tickets.ics);
ticketRouter.get('/:id', tickets.detail);
router.use('/tickets', ticketRouter);

// ---- check-in ----
const checkinRouter = Router();
checkinRouter.use(authenticate, requireRole('STAFF', 'ORGANIZER', 'ADMIN'));
checkinRouter.post('/', checkin.scan);
checkinRouter.post('/manual', checkin.manual);
router.use('/checkin', checkinRouter);

const staffRouter = Router();
staffRouter.use(authenticate, requireRole('STAFF'));
staffRouter.get('/events', events.staffEvents);
router.use('/staff', staffRouter);

// ---- notifications ----
const notificationRouter = Router();
notificationRouter.use(authenticate);
notificationRouter.get('/', notifications.list);
notificationRouter.post('/read-all', notifications.readAll);
notificationRouter.post('/:id/read', notifications.read);
router.use('/notifications', notificationRouter);

// ---- admin ----
const adminRouter = Router();
adminRouter.use(authenticate, requireRole('ADMIN'));
adminRouter.get('/users', admin.users);
adminRouter.patch('/users/:id', admin.updateUser);
adminRouter.get('/organizers/pending', admin.pendingOrganizers);
adminRouter.get('/events', admin.events);
adminRouter.post('/events/:id/approve', admin.approve);
adminRouter.post('/events/:id/unpublish', admin.unpublish);
adminRouter.get('/stats', admin.stats);
router.use('/admin', adminRouter);

export default router;
