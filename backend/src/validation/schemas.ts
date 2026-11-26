import { z } from 'zod';

export const ROLES = ['ATTENDEE', 'ORGANIZER', 'STAFF', 'ADMIN'] as const;
export const CATEGORIES = ['conference', 'workshop', 'concert', 'sports', 'exhibition'] as const;
export const EVENT_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'PUBLISHED',
  'CANCELLED',
  'COMPLETED',
] as const;

const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

const date = z.coerce.date({ invalid_type_error: 'Enter a valid date.' });

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password,
  phone: z.string().trim().max(30).optional().or(z.literal('').transform(() => undefined)),
  role: z.enum(['ATTENDEE', 'ORGANIZER']).default('ATTENDEE'),
  organizationName: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  organizationName: z.string().trim().max(120).nullable().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password,
});

export const eventSchema = z.object({
  title: z.string().trim().min(3, 'Give the event a title.').max(160),
  description: z.string().trim().min(10, 'Describe the event in a sentence or two.').max(8000),
  category: z.enum(CATEGORIES),
  location: z.string().trim().min(3, 'Add a venue or address.').max(200),
  startAt: date,
  endAt: date,
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1.').max(200000),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  refundable: z.boolean().optional(),
  refundDeadlineHours: z.coerce.number().int().min(0).max(720).optional(),
});

export const eventUpdateSchema = eventSchema.partial();

export const ticketTypeSchema = z.object({
  name: z.string().trim().min(1, 'Name the ticket type.').max(60),
  price: z.coerce.number().min(0, 'Price cannot be negative.').max(1000000),
  quantity: z.coerce.number().int().min(1).max(200000),
  saleStart: date,
  saleEnd: date,
  maxPerOrder: z.coerce.number().int().min(1).max(20).default(6),
});

export const ticketTypeUpdateSchema = ticketTypeSchema.partial();

export const bookingSchema = z.object({
  eventId: z.string().min(1),
  items: z
    .array(
      z.object({
        ticketTypeId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, 'Choose at least one ticket.').max(20),
      }),
    )
    .min(1, 'Choose at least one ticket.')
    .max(20),
});

export const paymentSchema = z.object({
  bookingId: z.string().min(1),
  cardNumber: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .refine((v) => /^\d{16}$/.test(v), 'Enter a valid 16-digit card number.'),
  expiry: z
    .string()
    .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Use MM/YY.')
    .refine((v) => {
      const [mm, yy] = v.split('/').map(Number);
      const end = new Date(2000 + yy, mm, 1);
      return end > new Date();
    }, 'That card has expired.'),
  cvc: z.string().regex(/^\d{3,4}$/, 'Enter the 3 or 4 digit code.'),
  name: z.string().trim().min(2, 'Enter the name on the card.').max(80),
});

export const checkinSchema = z.object({
  qrToken: z.string().min(10, 'Scan a ticket QR code.'),
  eventId: z.string().min(1, 'Choose an event.'),
});

export const manualCheckinSchema = z
  .object({
    ticketCode: z.string().trim().min(3).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    eventId: z.string().min(1, 'Choose an event.'),
  })
  .refine((v) => Boolean(v.ticketCode || v.email), {
    message: 'Enter a ticket code or the attendee email.',
  });

export const staffSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter the staff member email.'),
});

export const adminUpdateUserSchema = z.object({
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  isApproved: z.boolean().optional(),
});

export const attendeesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['ALL', 'VALID', 'USED', 'CANCELLED']).default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const eventsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(40).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  location: z.string().trim().max(120).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['date', 'priceAsc', 'priceDesc', 'newest']).default('date'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(9),
});

export type EventInput = z.infer<typeof eventSchema>;
export type TicketTypeInput = z.infer<typeof ticketTypeSchema>;
