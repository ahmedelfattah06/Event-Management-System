export type Role = 'ATTENDEE' | 'ORGANIZER' | 'STAFF' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  isActive: boolean;
  isApproved: boolean;
  organizationName?: string | null;
  createdAt?: string;
}

export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  price: number;
  quantity: number;
  sold: number;
  held: number;
  available: number;
  maxPerOrder: number;
  saleStart: string;
  saleEnd: string;
}

export type EventStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';

export interface Event {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  capacity: number;
  imageUrl?: string | null;
  status: EventStatus;
  refundable: boolean;
  refundDeadlineHours: number;
  createdAt: string;
  ticketTypes: TicketType[];
  minPrice?: number;
  availability?: number;
  soldOut?: boolean;
  isFree?: boolean;
  organizer?: { id: string; name: string; organizationName?: string | null; email?: string };
  stats?: { sold: number; revenue: number; confirmedBookings: number; checkedIn: number };
}

export interface Attendance {
  id: string;
  ticketId: string;
  checkInTime: string;
  method: 'QR' | 'MANUAL';
  staff?: { name: string } | null;
}

export interface Ticket {
  id: string;
  bookingId: string;
  ticketTypeId: string;
  ticketCode: string;
  qrToken: string;
  status: 'VALID' | 'USED' | 'CANCELLED';
  holderName: string;
  issuedAt: string;
  ticketType: TicketType;
  attendance?: Attendance | null;
  booking: Booking;
  qrDataUrl?: string;
}

export interface BookingItem {
  id: string;
  ticketTypeId: string;
  quantity: number;
  unitPrice: number;
  ticketType: TicketType;
}

export interface Payment {
  id: string;
  amount: number;
  method: string;
  last4?: string | null;
  status: 'SUCCESS' | 'FAILED' | 'REFUNDED';
  transactionRef: string;
  paidAt: string;
}

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  totalAmount: number;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
  event: Event;
  items: BookingItem[];
  tickets: Ticket[];
  payment?: Payment | null;
  user?: { id: string; name: string; email: string };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Dashboard {
  event: Pick<Event, 'id' | 'title' | 'startAt' | 'endAt' | 'status' | 'capacity' | 'location' | 'imageUrl'>;
  totals: {
    ticketsSold: number;
    revenue: number;
    occupancyPercent: number;
    checkedIn: number;
    checkInPercent: number;
    pendingBookings: number;
    confirmedBookings: number;
  };
  salesByDay: { date: string; tickets: number; revenue: number }[];
  byTicketType: { name: string; sold: number; revenue: number; quantity: number }[];
  checkInsByHour: { hour: number; count: number }[];
  recentBookings: {
    id: string;
    name: string;
    email: string;
    total: number;
    status: string;
    createdAt: string;
    tickets: number;
  }[];
  latestCheckIns: {
    id: string;
    name: string;
    ticketType: string;
    ticketCode: string;
    checkInTime: string;
    method: string;
    staff: string;
  }[];
}

export interface Notification {
  id: string;
  type: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  sentAt: string;
}

export interface StaffEvent {
  id: string;
  title: string;
  location: string;
  startAt: string;
  endAt: string;
  status: string;
  imageUrl?: string | null;
  sold: number;
  checkedIn: number;
}

export interface CheckinResult {
  code: 'GRANTED' | 'ALREADY_USED' | 'INVALID' | 'WRONG_EVENT' | 'CANCELLED' | 'EVENT_NOT_ACTIVE';
  message: string;
  holderName?: string;
  ticketType?: string;
  ticketCode?: string;
  checkedInAt?: string;
}

export interface AdminStats {
  users: { total: number; byRole: Record<string, number> };
  events: { total: number; byStatus: Record<string, number> };
  ticketsSold: number;
  revenue: number;
  confirmedBookings: number;
  pendingOrganizers: number;
  pendingEvents: number;
}

export interface AdminUser extends User {
  _count?: { events: number; bookings: number };
}

export interface AdminEvent extends Event {
  organizer: { id: string; name: string; email: string; organizationName?: string | null };
  ticketsSold: number;
  _count?: { bookings: number; staff: number };
}

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}
