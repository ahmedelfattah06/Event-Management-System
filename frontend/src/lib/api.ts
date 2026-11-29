import axios, { AxiosError } from 'axios';
import type {
  AdminEvent,
  AdminStats,
  AdminUser,
  Booking,
  CheckinResult,
  Dashboard,
  Event,
  Notification,
  Paginated,
  StaffEvent,
  Ticket,
  User,
} from './types';
import { downloadUrl } from './format';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ems_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';
    if (status === 401 && !url.includes('/auth/login') && localStorage.getItem('ems_token')) {
      window.dispatchEvent(new Event('ems:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export interface ApiFailure {
  status?: number;
  code?: string;
  message: string;
}

export function apiFailure(error: unknown): ApiFailure {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: { code?: string; message?: string } } | undefined;
    return {
      status: error.response?.status,
      code: data?.error?.code,
      message: data?.error?.message || error.message,
    };
  }
  return { message: error instanceof Error ? error.message : 'Unknown error' };
}

type Translator = (key: string, options?: Record<string, unknown>) => string;

const codeKeys: Record<string, string> = {
  EMAIL_TAKEN: 'errors.emailTaken',
  INVALID_RESET_TOKEN: 'errors.invalidReset',
  CARD_DECLINED: 'checkout.declined',
  BOOKING_EXPIRED: 'checkout.expiredError',
  SOLD_OUT: 'event.bookingFailed',
  MAX_PER_ORDER: 'event.limitReached',
  REFUND_WINDOW_CLOSED: 'tickets.cancelFailed',
  NOT_REFUNDABLE: 'tickets.cancelFailed',
  SALE_ENDED: 'event.salesEnded',
  EVENT_STARTED: 'event.ended',
  EVENT_NOT_ON_SALE: 'event.notFound',
  ALREADY_USED: 'org.alreadyUsed',
  WRONG_EVENT: 'org.wrongEvent',
  CANCELLED: 'org.cancelledTicket',
  EVENT_NOT_ACTIVE: 'org.eventNotActive',
  UNAUTHORIZED: 'errors.unauthorized',
  FORBIDDEN: 'errors.forbidden',
  RATE_LIMITED: 'errors.rateLimited',
  VALIDATION_ERROR: 'errors.validation',
};

export function describeError(error: unknown, t: Translator): string {
  if (axios.isAxiosError(error) && !error.response) return t('errors.network');
  const failure = apiFailure(error);
  if (failure.status === 401) return t('errors.unauthorized');
  if (failure.status === 403) return t('errors.forbidden');
  if (failure.code && codeKeys[failure.code]) return t(codeKeys[failure.code]);
  if (failure.code === 'INVALID_CREDENTIALS') return t('errors.invalidCredentials');
  return failure.message || t('errors.generic');
}

/* ------------------------------- auth ------------------------------- */
export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ user: User; token: string }>('/auth/login', { email, password }).then((r) => r.data),
  register: (payload: Record<string, unknown>) =>
    api.post<{ user: User; token: string }>('/auth/register', payload).then((r) => r.data),
  me: () => api.get<{ user: User }>('/auth/me').then((r) => r.data.user),
  updateMe: (payload: Partial<Pick<User, 'name' | 'phone' | 'organizationName'>>) =>
    api.patch<{ user: User }>('/auth/me', payload).then((r) => r.data.user),
  forgot: (email: string) =>
    api
      .post<{ sent: boolean; devResetToken?: string }>('/auth/forgot-password', { email })
      .then((r) => r.data),
  reset: (token: string, password: string) =>
    api.post('/auth/reset-password', { token, password }).then((r) => r.data),
};

/* ------------------------------ events ------------------------------ */
export interface EventQuery {
  search?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  page?: number;
  limit?: number;
}

export const eventsApi = {
  list: (params: EventQuery) =>
    api.get<Paginated<Event>>('/events', { params }).then((r) => r.data),
  get: (id: string) => api.get<{ event: Event }>(`/events/${id}`).then((r) => r.data.event),
  mine: () => api.get<{ events: Event[] }>('/organizer/events').then((r) => r.data.events),
  overview: () => api.get('/organizer/overview').then((r) => r.data),
  managed: (id: string) => api.get<{ event: Event }>(`/events/${id}/manage`).then((r) => r.data.event),
  create: (payload: Record<string, unknown>) =>
    api.post<{ event: Event }>('/events', payload).then((r) => r.data.event),
  update: (id: string, payload: Record<string, unknown>) =>
    api.patch<{ event: Event }>(`/events/${id}`, payload).then((r) => r.data.event),
  remove: (id: string) => api.delete(`/events/${id}`).then((r) => r.data),
  publish: (id: string) =>
    api.post<{ event: Event }>(`/events/${id}/publish`).then((r) => r.data.event),
  cancel: (id: string) => api.post(`/events/${id}/cancel`).then((r) => r.data),
  uploadImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('image', file);
    return api
      .post<{ imageUrl: string; event: Event }>(`/events/${id}/image`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  addTicketType: (id: string, payload: Record<string, unknown>) =>
    api.post(`/events/${id}/ticket-types`, payload).then((r) => r.data.ticketType),
  updateTicketType: (id: string, ticketTypeId: string, payload: Record<string, unknown>) =>
    api.patch(`/events/${id}/ticket-types/${ticketTypeId}`, payload).then((r) => r.data.ticketType),
  deleteTicketType: (id: string, ticketTypeId: string) =>
    api.delete(`/events/${id}/ticket-types/${ticketTypeId}`).then((r) => r.data),
  staff: (id: string) => api.get(`/events/${id}/staff`).then((r) => r.data.staff as User[]),
  addStaff: (id: string, email: string) =>
    api.post(`/events/${id}/staff`, { email }).then((r) => r.data.staff as User),
  removeStaff: (id: string, userId: string) =>
    api.delete(`/events/${id}/staff/${userId}`).then((r) => r.data),
  dashboard: (id: string) => api.get<Dashboard>(`/events/${id}/dashboard`).then((r) => r.data),
  attendees: (
    id: string,
    params: { search?: string; status?: string; page?: number; limit?: number },
  ) =>
    api
      .get<Paginated<Ticket>>(`/events/${id}/attendees`, { params })
      .then((r) => r.data),
  exportCsv: async (id: string, filename: string) => {
    const res = await api.get(`/events/${id}/attendees/export.csv`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    downloadUrl(url, filename);
    URL.revokeObjectURL(url);
  },
};

/* ----------------------------- bookings ----------------------------- */
export const bookingsApi = {
  create: (eventId: string, items: { ticketTypeId: string; quantity: number }[]) =>
    api.post<{ booking: Booking }>('/bookings', { eventId, items }).then((r) => r.data.booking),
  mine: () => api.get<{ bookings: Booking[] }>('/bookings/mine').then((r) => r.data.bookings),
  get: (id: string) => api.get<{ booking: Booking }>(`/bookings/${id}`).then((r) => r.data.booking),
  cancel: (id: string) => api.post(`/bookings/${id}/cancel`).then((r) => r.data),
};

/* ----------------------------- payments ----------------------------- */
export const paymentsApi = {
  checkout: (
    bookingId: string,
    card: { cardNumber: string; expiry: string; cvc: string; name: string },
  ) =>
    api
      .post<{ status: 'SUCCESS'; booking: Booking }>('/payments/checkout', { bookingId, ...card })
      .then((r) => r.data),
};

/* ------------------------------ tickets ----------------------------- */
export const ticketsApi = {
  mine: () => api.get<{ tickets: Ticket[] }>('/tickets/mine').then((r) => r.data.tickets),
  get: (id: string) => api.get<{ ticket: Ticket }>(`/tickets/${id}`).then((r) => r.data.ticket),
  downloadPdf: async (id: string, filename: string) => {
    const res = await api.get(`/tickets/${id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    downloadUrl(url, filename);
    URL.revokeObjectURL(url);
  },
  downloadIcs: async (id: string, filename: string) => {
    const res = await api.get(`/tickets/${id}/calendar.ics`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    downloadUrl(url, filename);
    URL.revokeObjectURL(url);
  },
};

/* ------------------------------ check-in ---------------------------- */
export const checkinApi = {
  scan: (qrToken: string, eventId: string) =>
    api.post<CheckinResult>('/checkin', { qrToken, eventId }).then((r) => r.data),
  manual: (payload: { ticketCode?: string; email?: string; eventId: string }) =>
    api.post<CheckinResult>('/checkin/manual', payload).then((r) => r.data),
  staffEvents: () => api.get<{ events: StaffEvent[] }>('/staff/events').then((r) => r.data.events),
};

/* ---------------------------- notifications ------------------------- */
export const notificationsApi = {
  list: () =>
    api
      .get<{ items: Notification[]; unread: number }>('/notifications')
      .then((r) => r.data),
  read: (id: string) => api.post(`/notifications/${id}/read`).then((r) => r.data),
  readAll: () => api.post('/notifications/read-all').then((r) => r.data),
};

/* ------------------------------- admin ------------------------------ */
export const adminApi = {
  stats: () => api.get<AdminStats>('/admin/stats').then((r) => r.data),
  users: (params: { search?: string; role?: string }) =>
    api.get<{ users: AdminUser[] }>('/admin/users', { params }).then((r) => r.data.users),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    api.patch<{ user: AdminUser }>(`/admin/users/${id}`, payload).then((r) => r.data.user),
  pendingOrganizers: () =>
    api.get<{ organizers: AdminUser[] }>('/admin/organizers/pending').then((r) => r.data.organizers),
  events: (params: { status?: string; search?: string }) =>
    api.get<{ events: AdminEvent[] }>('/admin/events', { params }).then((r) => r.data.events),
  approve: (id: string) => api.post(`/admin/events/${id}/approve`).then((r) => r.data),
  unpublish: (id: string) => api.post(`/admin/events/${id}/unpublish`).then((r) => r.data),
};
