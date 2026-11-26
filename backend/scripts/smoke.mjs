// End-to-end smoke test against a running API. Usage: node scripts/smoke.mjs
const base = process.env.API ?? 'http://localhost:4000/api';

const api = async (path, { method = 'GET', token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const assert = (cond, message) => {
  if (!cond) throw new Error('FAIL: ' + message);
  console.log('ok  ' + message);
};

const login = async (email, password) => {
  const r = await api('/auth/login', { method: 'POST', body: { email, password } });
  assert(r.status === 200, `login ${email}`);
  return r.data.token;
};

const attendee = await login('attendee5@ems.com', 'Pass@1234');
const organizer = await login('organizer@ems.com', 'Pass@1234');
const staff = await login('staff1@ems.com', 'Staff@1234');

const events = await api('/events?search=Jazz');
assert(events.status === 200 && events.data.items.length === 1, 'search finds Cairo Jazz');
const event = events.data.items[0];
assert(event.ticketTypes.length === 3, 'event has 3 ticket types');

const general = event.ticketTypes.find((t) => t.price === 450);
const before = general.available;

const created = await api('/bookings', {
  method: 'POST',
  token: attendee,
  body: { eventId: event.id, items: [{ ticketTypeId: general.id, quantity: 2 }] },
});
assert(created.status === 201, 'booking created');
assert(created.data.booking.status === 'PENDING', 'booking is pending');
assert(created.data.booking.totalAmount === 900, 'total is 900');

const declined = await api('/payments/checkout', {
  method: 'POST',
  token: attendee,
  body: {
    bookingId: created.data.booking.id,
    cardNumber: '4000000000000002',
    expiry: '12/30',
    cvc: '123',
    name: 'Layla Nabil',
  },
});
assert(declined.status === 402 && declined.data.error.code === 'CARD_DECLINED', 'declined card rejected');

const paid = await api('/payments/checkout', {
  method: 'POST',
  token: attendee,
  body: {
    bookingId: created.data.booking.id,
    cardNumber: '4242424242424242',
    expiry: '12/30',
    cvc: '123',
    name: 'Layla Nabil',
  },
});
assert(paid.status === 200 && paid.data.status === 'SUCCESS', 'payment succeeds after retry');
assert(paid.data.booking.tickets.length === 2, 'two tickets issued');
assert(
  paid.data.booking.items.some((i) => i.ticketTypeId === general.id && i.quantity === 2),
  'booking items recorded',
);

const ticketId = paid.data.booking.tickets[0].id;
const ticket = await api(`/tickets/${ticketId}`, { token: attendee });
assert(ticket.status === 200 && ticket.data.ticket.qrDataUrl.startsWith('data:image/png'), 'ticket QR data url');

const pdf = await fetch(`${base}/tickets/${ticketId}/pdf`, {
  headers: { Authorization: `Bearer ${attendee}` },
});
const pdfBuf = Buffer.from(await pdf.arrayBuffer());
assert(pdf.status === 200 && pdfBuf.slice(0, 4).toString() === '%PDF', 'ticket PDF');

const ics = await fetch(`${base}/tickets/${ticketId}/calendar.ics`, {
  headers: { Authorization: `Bearer ${attendee}` },
});
const icsText = await ics.text();
assert(ics.status === 200 && icsText.includes('BEGIN:VCALENDAR'), 'ticket .ics');

const qrToken = ticket.data.ticket.qrToken;
const granted = await api('/checkin', { method: 'POST', token: staff, body: { qrToken, eventId: event.id } });
assert(granted.status === 200 && granted.data.code === 'GRANTED', 'first scan GRANTED');
const again = await api('/checkin', { method: 'POST', token: staff, body: { qrToken, eventId: event.id } });
assert(again.data.code === 'ALREADY_USED', 'second scan ALREADY_USED');

const tampered = await api('/checkin', {
  method: 'POST',
  token: staff,
  body: { qrToken: qrToken.slice(0, -2) + 'aa', eventId: event.id },
});
assert(tampered.data.code === 'INVALID', 'tampered QR INVALID');

const otherEvent = (await api('/events?search=Summit')).data.items[0];
const wrong = await api('/checkin', {
  method: 'POST',
  token: staff,
  body: { qrToken, eventId: otherEvent.id },
});
assert(wrong.status === 403 || wrong.data.code === 'WRONG_EVENT', 'wrong event rejected');

const dash = await api(`/events/${event.id}/dashboard`, { token: organizer });
assert(dash.status === 200 && dash.data.totals.ticketsSold > 0, 'dashboard totals');
assert(dash.data.salesByDay.length === 14, 'dashboard sales series');

const attendees = await api(`/events/${event.id}/attendees?search=Layla`, { token: organizer });
assert(attendees.status === 200 && attendees.data.items.length >= 1, 'attendee search');

const csv = await fetch(`${base}/events/${event.id}/attendees/export.csv`, {
  headers: { Authorization: `Bearer ${organizer}` },
});
assert(csv.status === 200 && (await csv.text()).includes('Ticket code'), 'CSV export');

const forbidden = await api(`/events/${event.id}/dashboard`, { token: attendee });
assert(forbidden.status === 403, 'attendee blocked from organizer dashboard');

const cancel = await api(`/bookings/${created.data.booking.id}/cancel`, { method: 'POST', token: attendee });
assert(cancel.status === 200 && cancel.data.refunded === true, 'booking cancelled with refund');

const afterCancel = (await api(`/events?search=Jazz`)).data.items[0].ticketTypes.find((t) => t.id === general.id);
assert(afterCancel.available >= before - 0, 'stock released after cancel');

console.log('\nSmoke test passed.');
