import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { hashPassword, signAccessToken } from '../src/lib/security';

const PASSWORD = 'Pass@1234';
const BACKEND_ROOT = path.resolve(process.cwd());

let app: Express;

interface TestUser {
  id: string;
  name: string;
  email: string;
  role: string;
  token: string;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function makeUser(
  email: string,
  role: string,
  overrides: { name?: string; isApproved?: boolean; organizationName?: string } = {},
): Promise<TestUser> {
  const user = await prisma.user.create({
    data: {
      name: overrides.name ?? email.split('@')[0],
      email,
      passwordHash: await hashPassword(PASSWORD),
      role,
      isApproved: overrides.isApproved ?? role !== 'ORGANIZER',
      organizationName: overrides.organizationName ?? null,
    },
  });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    token: signAccessToken({ sub: user.id, role: user.role }),
  };
}

interface TestEvent {
  id: string;
  title: string;
  typeId: string;
  typeName: string;
}

async function makeEvent(opts: {
  organizerId: string;
  status?: string;
  title?: string;
  category?: string;
  capacity?: number;
  startOffsetMs?: number;
  refundDeadlineHours?: number;
  quantity?: number;
  price?: number;
  maxPerOrder?: number;
  saleStartOffsetMs?: number;
  saleEndOffsetMs?: number;
}): Promise<TestEvent> {
  const startOffset = opts.startOffsetMs ?? 7 * 24 * 60 * 60 * 1000;
  const startAt = new Date(Date.now() + startOffset);
  const endAt = new Date(startAt.getTime() + 3 * 60 * 60 * 1000);
  const title = opts.title ?? `Test event ${Math.random().toString(36).slice(2, 8)}`;
  const event = await prisma.event.create({
    data: {
      organizerId: opts.organizerId,
      title,
      description: 'A test event created by the automated suite for verification.',
      category: opts.category ?? 'concert',
      location: 'Test Venue, Cairo',
      startAt,
      endAt,
      capacity: opts.capacity ?? 100,
      status: opts.status ?? 'PUBLISHED',
      refundable: true,
      refundDeadlineHours: opts.refundDeadlineHours ?? 24,
    },
  });
  const type = await prisma.ticketType.create({
    data: {
      eventId: event.id,
      name: 'General',
      price: opts.price ?? 100,
      quantity: opts.quantity ?? 20,
      maxPerOrder: opts.maxPerOrder ?? 6,
      saleStart: new Date(Date.now() + (opts.saleStartOffsetMs ?? -60 * 60 * 1000)),
      saleEnd: new Date(Date.now() + (opts.saleEndOffsetMs ?? 3 * 24 * 60 * 60 * 1000)),
    },
  });
  return { id: event.id, title, typeId: type.id, typeName: type.name };
}

async function hold(
  user: TestUser,
  event: TestEvent,
  quantity = 1,
  typeId = event.typeId,
) {
  return request(app)
    .post('/api/bookings')
    .set(auth(user.token))
    .send({ eventId: event.id, items: [{ ticketTypeId: typeId, quantity }] });
}

async function pay(user: TestUser, bookingId: string, cardNumber = '4242424242424242') {
  return request(app).post('/api/payments/checkout').set(auth(user.token)).send({
    bookingId,
    cardNumber,
    expiry: '12/40',
    cvc: '123',
    name: 'Test Cardholder',
  });
}

/** Creates a booking, pays for it, and returns the confirmed booking + its tickets. */
async function buyTickets(user: TestUser, event: TestEvent, quantity = 1) {
  const res = await hold(user, event, quantity);
  expect(res.status).toBe(201);
  const bookingId = res.body.booking.id as string;
  const paid = await pay(user, bookingId);
  expect(paid.status).toBe(200);
  const booking = paid.body.booking;
  return { booking, bookingId, tickets: booking.tickets as Array<{ id: string; qrToken: string; ticketCode: string }> };
}

let admin: TestUser;
let organizer: TestUser;
let organizerB: TestUser;
let pendingOrganizer: TestUser;
let staff: TestUser;
let staff2: TestUser;
let attendee: TestUser;
let attendee2: TestUser;
let attendee3: TestUser;

beforeAll(async () => {
  execSync('npx prisma db push --force-reset --skip-generate --schema prisma/schema.prisma', {
    cwd: BACKEND_ROOT,
    stdio: 'ignore',
    env: { ...process.env },
  });

  app = createApp();

  admin = await makeUser('admin@test.local', 'ADMIN', { name: 'Admin User' });
  organizer = await makeUser('organizer@test.local', 'ORGANIZER', {
    name: 'Organizer One',
    isApproved: true,
    organizationName: 'Nile Stages',
  });
  organizerB = await makeUser('organizer2@test.local', 'ORGANIZER', {
    name: 'Organizer Two',
    isApproved: true,
    organizationName: 'Delta Events',
  });
  pendingOrganizer = await makeUser('pending@test.local', 'ORGANIZER', {
    name: 'Pending Organizer',
    isApproved: false,
    organizationName: 'Waiting Room',
  });
  staff = await makeUser('staff@test.local', 'STAFF', { name: 'Gate Staff' });
  staff2 = await makeUser('staff2@test.local', 'STAFF', { name: 'Other Staff' });
  attendee = await makeUser('attendee@test.local', 'ATTENDEE', { name: 'Attendee One' });
  attendee2 = await makeUser('attendee2@test.local', 'ATTENDEE', { name: 'Attendee Two' });
  attendee3 = await makeUser('attendee3@test.local', 'ATTENDEE', { name: 'Attendee Three' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('health', () => {
  it('reports the API and database as up', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('returns a structured 404 for unknown endpoints', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('authentication', () => {
  it('registers an attendee and returns a token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'New Person',
      email: 'newperson@test.local',
      password: 'Secret@123',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('ATTENDEE');
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('rejects a duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Copy Cat',
      email: 'newperson@test.local',
      password: 'Secret@123',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects weak passwords with a validation error', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Weak Pass',
      email: 'weak@test.local',
      password: 'short',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with correct credentials and rejects wrong ones', async () => {
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: attendee.email, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe(attendee.email);

    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: attendee.email, password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHORIZED');
  });

  it('requires a token for /auth/me and returns the current user', async () => {
    const anon = await request(app).get('/api/auth/me');
    expect(anon.status).toBe(401);

    const me = await request(app).get('/api/auth/me').set(auth(attendee.token));
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(attendee.id);
  });

  it('updates the profile', async () => {
    const res = await request(app)
      .patch('/api/auth/me')
      .set(auth(attendee2.token))
      .send({ name: 'Renamed Attendee', phone: '+20 100 000 0000' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Renamed Attendee');
    expect(res.body.user.phone).toBe('+20 100 000 0000');
  });

  it('resets a password through the dev token flow', async () => {
    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: attendee3.email });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetToken).toBeTruthy();

    const reset = await request(app).post('/api/auth/reset-password').send({
      token: forgot.body.devResetToken,
      password: 'BrandNew@123',
    });
    expect(reset.status).toBe(200);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: attendee3.email, password: 'BrandNew@123' });
    expect(login.status).toBe(200);
  });

  it('rejects an invalid reset token', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'not-a-real-token-value', password: 'Whatever@123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_RESET_TOKEN');
  });
});

describe('role-based access control', () => {
  it('blocks attendees from creating events', async () => {
    const res = await request(app)
      .post('/api/events')
      .set(auth(attendee.token))
      .send({ title: 'Nope' });
    expect(res.status).toBe(403);
  });

  it('blocks attendees from admin endpoints', async () => {
    const res = await request(app).get('/api/admin/stats').set(auth(attendee.token));
    expect(res.status).toBe(403);
  });

  it('blocks gate staff from organizer endpoints', async () => {
    const res = await request(app).get('/api/organizer/events').set(auth(staff.token));
    expect(res.status).toBe(403);
  });

  it('blocks one organizer from managing another organizer event', async () => {
    const event = await makeEvent({ organizerId: organizerB.id, status: 'DRAFT' });
    const res = await request(app)
      .get(`/api/events/${event.id}/manage`)
      .set(auth(organizer.token));
    expect(res.status).toBe(403);
  });
});

describe('event lifecycle', () => {
  it('creates a draft, hides it from the public, and validates input', async () => {
    const startAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000);
    const created = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'Draft Gala',
        description: 'A black-tie evening for the test suite and its guests.',
        category: 'conference',
        location: 'Grand Hall, Cairo',
        startAt,
        endAt,
        capacity: 50,
      });
    expect(created.status).toBe(201);
    expect(created.body.event.status).toBe('DRAFT');
    const id = created.body.event.id as string;

    const publicDetail = await request(app).get(`/api/events/${id}`);
    expect(publicDetail.status).toBe(404);

    const listing = await request(app).get('/api/events?limit=48');
    expect(listing.status).toBe(200);
    expect(listing.body.items.some((e: { id: string }) => e.id === id)).toBe(false);

    const missingTitle = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({ description: 'too short' });
    expect(missingTitle.status).toBe(400);
    expect(missingTitle.body.error.code).toBe('VALIDATION_ERROR');

    const past = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'Past Event',
        description: 'This event is deliberately in the past for validation.',
        category: 'concert',
        location: 'Somewhere',
        startAt: new Date(Date.now() - 60_000),
        endAt: new Date(Date.now() + 60_000),
        capacity: 10,
      });
    expect(past.status).toBe(400);
    expect(past.body.error.code).toBe('START_IN_PAST');
  });

  it('requires ticket types before publishing', async () => {
    const startAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const created = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'No Tickets Yet',
        description: 'This event has no ticket types and cannot be published.',
        category: 'workshop',
        location: 'Studio, Cairo',
        startAt,
        endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
        capacity: 10,
      });
    const res = await request(app)
      .post(`/api/events/${created.body.event.id}/publish`)
      .set(auth(organizer.token));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NO_TICKET_TYPES');
  });

  it('accepts raster posters and rejects SVG uploads', async () => {
    const startAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const created = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'Poster Upload',
        description: 'An event used to verify the poster upload restrictions.',
        category: 'exhibition',
        location: 'Gallery, Cairo',
        startAt,
        endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
        capacity: 20,
      });
    const id = created.body.event.id as string;

    const accepted = await request(app)
      .post(`/api/events/${id}/image`)
      .set(auth(organizer.token))
      .attach(
        'image',
        Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex'),
        { filename: 'poster.png', contentType: 'image/png' },
      );
    expect(accepted.status).toBe(200);
    expect(accepted.body.imageUrl).toContain('/uploads/');

    const uploaded = path.join(process.cwd(), 'uploads', path.basename(accepted.body.imageUrl as string));
    if (fs.existsSync(uploaded)) fs.unlinkSync(uploaded);

    const rejected = await request(app)
      .post(`/api/events/${id}/image`)
      .set(auth(organizer.token))
      .attach('image', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
        filename: 'poster.svg',
        contentType: 'image/svg+xml',
      });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe('UPLOAD_ERROR');
  });

  it('rejects ticket quantities beyond capacity', async () => {
    const startAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const created = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'Tiny Room',
        description: 'A very small room used to test capacity validation.',
        category: 'workshop',
        location: 'Tiny Room, Cairo',
        startAt,
        endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
        capacity: 5,
      });
    const id = created.body.event.id as string;
    const res = await request(app)
      .post(`/api/events/${id}/ticket-types`)
      .set(auth(organizer.token))
      .send({
        name: 'Seat',
        price: 50,
        quantity: 10,
        saleStart: new Date(Date.now() - 60_000),
        saleEnd: new Date(Date.now() + 86_400_000),
        maxPerOrder: 2,
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CAPACITY_EXCEEDED');
  });

  it('publishes an approved organizer event and shows it publicly', async () => {
    const startAt = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000);
    const created = await request(app)
      .post('/api/events')
      .set(auth(organizer.token))
      .send({
        title: 'Public Launch Party',
        description: 'A public event used to verify the publish pipeline.',
        category: 'concert',
        location: 'Rooftop, Cairo',
        startAt,
        endAt: new Date(startAt.getTime() + 3 * 60 * 60 * 1000),
        capacity: 40,
      });
    const id = created.body.event.id as string;

    const type = await request(app)
      .post(`/api/events/${id}/ticket-types`)
      .set(auth(organizer.token))
      .send({
        name: 'Entry',
        price: 120,
        quantity: 30,
        saleStart: new Date(Date.now() - 60_000),
        saleEnd: new Date(Date.now() + 2 * 86_400_000),
        maxPerOrder: 4,
      });
    expect(type.status).toBe(201);

    const published = await request(app)
      .post(`/api/events/${id}/publish`)
      .set(auth(organizer.token));
    expect(published.status).toBe(200);
    expect(published.body.event.status).toBe('PUBLISHED');

    const detail = await request(app).get(`/api/events/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.event.ticketTypes[0].available).toBe(30);
  });

  it('routes unapproved organizers through admin approval', async () => {
    const event = await makeEvent({
      organizerId: pendingOrganizer.id,
      status: 'DRAFT',
      title: 'Waiting For Approval',
    });
    const publish = await request(app)
      .post(`/api/events/${event.id}/publish`)
      .set(auth(pendingOrganizer.token));
    expect(publish.status).toBe(200);
    expect(publish.body.event.status).toBe('PENDING_APPROVAL');

    const pending = await request(app)
      .get('/api/admin/events?status=PENDING_APPROVAL')
      .set(auth(admin.token));
    expect(pending.status).toBe(200);
    expect(pending.body.events.some((e: { id: string }) => e.id === event.id)).toBe(true);

    const approve = await request(app)
      .post(`/api/admin/events/${event.id}/approve`)
      .set(auth(admin.token));
    expect(approve.status).toBe(200);
    expect(approve.body.event.status).toBe('PUBLISHED');
  });

  it('lets an admin unpublish an event and hides it again', async () => {
    const event = await makeEvent({ organizerId: organizer.id, title: 'To Be Unpublished' });
    const res = await request(app)
      .post(`/api/admin/events/${event.id}/unpublish`)
      .set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('DRAFT');

    const publicDetail = await request(app).get(`/api/events/${event.id}`);
    expect(publicDetail.status).toBe(404);
  });

  it('blocks shrinking capacity below existing ticket quantities', async () => {
    const event = await makeEvent({
      organizerId: organizer.id,
      status: 'DRAFT',
      capacity: 100,
      quantity: 40,
    });
    const res = await request(app)
      .patch(`/api/events/${event.id}`)
      .set(auth(organizer.token))
      .send({ capacity: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CAPACITY_TOO_SMALL');
  });

  it('protects ticket types that are already held or sold', async () => {
    const event = await makeEvent({ organizerId: organizer.id, quantity: 5 });
    const booking = await hold(attendee, event, 2);
    expect(booking.status).toBe(201);

    const shrink = await request(app)
      .patch(`/api/events/${event.id}/ticket-types/${event.typeId}`)
      .set(auth(organizer.token))
      .send({ quantity: 1 });
    expect(shrink.status).toBe(400);
    expect(shrink.body.error.code).toBe('QUANTITY_TOO_SMALL');

    await pay(attendee, booking.body.booking.id);
    const remove = await request(app)
      .delete(`/api/events/${event.id}/ticket-types/${event.typeId}`)
      .set(auth(organizer.token));
    expect(remove.status).toBe(409);
    expect(remove.body.error.code).toBe('TICKETS_IN_USE');
  });
});

describe('public discovery', () => {
  it('filters by category and search text', async () => {
    const marker = 'Zebra';
    const event = await makeEvent({
      organizerId: organizer.id,
      title: `${marker} Night`,
      category: 'concert',
    });
    const res = await request(app).get(`/api/events?category=concert&search=${marker}`);
    expect(res.status).toBe(200);
    expect(res.body.items.some((e: { id: string }) => e.id === event.id)).toBe(true);
    expect(res.body.items.every((e: { category: string }) => e.category === 'concert')).toBe(true);
  });

  it('sorts by price and paginates', async () => {
    const res = await request(app).get('/api/events?sort=priceAsc&page=1&limit=2');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(2);
    expect(res.body.page).toBe(1);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    const prices = res.body.items.map((e: { minPrice: number }) => e.minPrice);
    expect([...prices].sort((a: number, b: number) => a - b)).toEqual(prices);
  });
});

describe('booking holds and stock', () => {
  it('creates a hold and reduces availability', async () => {
    const event = await makeEvent({ organizerId: organizer.id, quantity: 10 });
    const res = await hold(attendee, event, 2);
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('PENDING');
    expect(res.body.booking.tickets).toHaveLength(0);

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.body.event.ticketTypes[0].available).toBe(8);
  });

  it('enforces the per-order maximum', async () => {
    const event = await makeEvent({ organizerId: organizer.id, maxPerOrder: 2 });
    const res = await hold(attendee, event, 3);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MAX_PER_ORDER');
  });

  it('refuses unpublished events and ended sales', async () => {
    const draft = await makeEvent({ organizerId: organizer.id, status: 'DRAFT' });
    const draftRes = await hold(attendee, draft);
    expect(draftRes.status).toBe(400);
    expect(draftRes.body.error.code).toBe('EVENT_NOT_ON_SALE');

    const ended = await makeEvent({
      organizerId: organizer.id,
      saleEndOffsetMs: -60 * 60 * 1000,
    });
    const endedRes = await hold(attendee, ended);
    expect(endedRes.status).toBe(400);
    expect(endedRes.body.error.code).toBe('SALE_ENDED');
  });

  it('releases stock when a pending hold is cancelled', async () => {
    const event = await makeEvent({ organizerId: organizer.id, quantity: 4 });
    const res = await hold(attendee, event, 2);
    expect(res.status).toBe(201);

    const cancel = await request(app)
      .post(`/api/bookings/${res.body.booking.id}/cancel`)
      .set(auth(attendee.token));
    expect(cancel.status).toBe(200);
    expect(cancel.body.cancelled).toBe(true);

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.body.event.ticketTypes[0].available).toBe(4);
  });

  it('confirms free bookings immediately and issues tickets', async () => {
    const event = await makeEvent({ organizerId: organizer.id, price: 0, quantity: 5 });
    const res = await hold(attendee, event, 2);
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('CONFIRMED');
    expect(res.body.booking.tickets).toHaveLength(2);

    const mine = await request(app).get('/api/tickets/mine').set(auth(attendee.token));
    expect(mine.status).toBe(200);
    expect(mine.body.tickets.length).toBeGreaterThanOrEqual(2);
  });
});

describe('payments, tickets and QR', () => {
  it('declines a card, keeps the hold, then succeeds on retry', async () => {
    const event = await makeEvent({ organizerId: organizer.id, quantity: 6 });
    const res = await hold(attendee, event, 2);
    const bookingId = res.body.booking.id as string;

    const declined = await pay(attendee, bookingId, '4000000000000002');
    expect(declined.status).toBe(402);
    expect(declined.body.error.code).toBe('CARD_DECLINED');

    const stillPending = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set(auth(attendee.token));
    expect(stillPending.body.booking.status).toBe('PENDING');

    const success = await pay(attendee, bookingId);
    expect(success.status).toBe(200);
    expect(success.body.status).toBe('SUCCESS');
    expect(success.body.booking.status).toBe('CONFIRMED');
    expect(success.body.booking.tickets).toHaveLength(2);
    expect(success.body.booking.payment.status).toBe('SUCCESS');
    expect(success.body.booking.payment.last4).toBe('4242');

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.body.event.ticketTypes[0].available).toBe(4);
  });

  it('returns a QR data URL, a PDF and an ICS calendar file', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    const { tickets } = await buyTickets(attendee, event, 1);
    const ticketId = tickets[0].id;

    const detail = await request(app).get(`/api/tickets/${ticketId}`).set(auth(attendee.token));
    expect(detail.status).toBe(200);
    expect(detail.body.ticket.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(detail.body.ticket.qrToken).toBe(tickets[0].qrToken);

    const pdf = await request(app)
      .get(`/api/tickets/${ticketId}/pdf`)
      .set(auth(attendee.token))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const ics = await request(app)
      .get(`/api/tickets/${ticketId}/calendar.ics`)
      .set(auth(attendee.token));
    expect(ics.status).toBe(200);
    expect(ics.headers['content-type']).toContain('text/calendar');
    expect(ics.text).toContain('BEGIN:VCALENDAR');

    const other = await request(app).get(`/api/tickets/${ticketId}`).set(auth(attendee2.token));
    expect(other.status).toBe(403);
  });

  it('rejects a tampered QR signature', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    const { tickets } = await buyTickets(attendee, event, 1);
    const token = tickets[0].qrToken;
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;

    const res = await request(app)
      .post('/api/checkin')
      .set(auth(admin.token))
      .send({ qrToken: tampered, eventId: event.id });
    expect(res.status).toBe(200);
    expect(res.body.code).toBe('INVALID');
  });

  it('rejects a valid QR at the wrong event gate', async () => {
    const eventA = await makeEvent({ organizerId: organizer.id, title: 'Gate A' });
    const eventB = await makeEvent({ organizerId: organizer.id, title: 'Gate B' });
    const { tickets } = await buyTickets(attendee, eventA, 1);

    const res = await request(app)
      .post('/api/checkin')
      .set(auth(admin.token))
      .send({ qrToken: tickets[0].qrToken, eventId: eventB.id });
    expect(res.status).toBe(200);
    expect(res.body.code).toBe('WRONG_EVENT');
  });

  it('admits a ticket exactly once under concurrent scans', async () => {
    const event = await makeEvent({ organizerId: organizer.id, title: 'Race Gate' });
    const { tickets } = await buyTickets(attendee, event, 1);
    const token = tickets[0].qrToken;

    const attempts = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/checkin')
          .set(auth(admin.token))
          .send({ qrToken: token, eventId: event.id }),
      ),
    );
    const codes = attempts.map((r) => r.body.code);
    expect(codes.filter((c) => c === 'GRANTED')).toHaveLength(1);
    expect(codes.filter((c) => c === 'ALREADY_USED')).toHaveLength(9);
    expect(attempts.every((r) => r.status === 200)).toBe(true);
  });

  it('checks in by an upper-cased ticket code (case regression)', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    const { tickets } = await buyTickets(attendee, event, 1);
    const code = tickets[0].ticketCode;

    const res = await request(app)
      .post('/api/checkin/manual')
      .set(auth(organizer.token))
      .send({ ticketCode: code.toUpperCase(), eventId: event.id });
    expect(res.status).toBe(200);
    expect(res.body.code).toBe('GRANTED');
    expect(res.body.ticketCode).toBe(code);
  });

  it('checks in by attendee email', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    await buyTickets(attendee2, event, 1);

    const res = await request(app)
      .post('/api/checkin/manual')
      .set(auth(organizer.token))
      .send({ email: attendee2.email, eventId: event.id });
    expect(res.status).toBe(200);
    expect(res.body.code).toBe('GRANTED');
  });

  it('only lets assigned staff or the organizer scan', async () => {
    const event = await makeEvent({ organizerId: organizer.id });

    const assign = await request(app)
      .post(`/api/events/${event.id}/staff`)
      .set(auth(organizer.token))
      .send({ email: staff.email });
    expect(assign.status).toBe(201);

    const staffEvents = await request(app).get('/api/staff/events').set(auth(staff.token));
    expect(staffEvents.status).toBe(200);
    expect(staffEvents.body.events.some((e: { id: string }) => e.id === event.id)).toBe(true);

    const { tickets } = await buyTickets(attendee, event, 1);
    const granted = await request(app)
      .post('/api/checkin')
      .set(auth(staff.token))
      .send({ qrToken: tickets[0].qrToken, eventId: event.id });
    expect(granted.body.code).toBe('GRANTED');

    const outsider = await request(app)
      .post('/api/checkin')
      .set(auth(staff2.token))
      .send({ qrToken: tickets[0].qrToken, eventId: event.id });
    expect(outsider.status).toBe(403);

    const attendeeScan = await request(app)
      .post('/api/checkin')
      .set(auth(attendee.token))
      .send({ qrToken: tickets[0].qrToken, eventId: event.id });
    expect(attendeeScan.status).toBe(403);
  });
});

describe('cancellation and refunds', () => {
  it('refunds a confirmed booking and restores stock', async () => {
    const event = await makeEvent({ organizerId: organizer.id, quantity: 5 });
    const { bookingId } = await buyTickets(attendee, event, 2);

    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(auth(attendee.token));
    expect(res.status).toBe(200);
    expect(res.body.refunded).toBe(true);

    const booking = await request(app).get(`/api/bookings/${bookingId}`).set(auth(attendee.token));
    expect(booking.body.booking.status).toBe('CANCELLED');
    expect(booking.body.booking.payment.status).toBe('REFUNDED');
    expect(booking.body.booking.tickets.every((t: { status: string }) => t.status === 'CANCELLED')).toBe(true);

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.body.event.ticketTypes[0].available).toBe(5);
  });

  it('refuses refunds after the deadline', async () => {
    const event = await makeEvent({
      organizerId: organizer.id,
      startOffsetMs: 2 * 60 * 60 * 1000,
      refundDeadlineHours: 24,
    });
    const { bookingId } = await buyTickets(attendee, event, 1);

    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(auth(attendee.token));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('REFUND_WINDOW_CLOSED');
  });
});

describe('dashboards and exports', () => {
  it('returns organizer dashboard totals and breakdowns', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    await buyTickets(attendee, event, 2);

    const res = await request(app)
      .get(`/api/events/${event.id}/dashboard`)
      .set(auth(organizer.token));
    expect(res.status).toBe(200);
    expect(res.body.totals.ticketsSold).toBe(2);
    expect(res.body.totals.revenue).toBe(200);
    expect(res.body.byTicketType[0].sold).toBe(2);
    expect(Array.isArray(res.body.salesByDay)).toBe(true);
    expect(res.body.recentBookings.length).toBeGreaterThanOrEqual(1);
  });

  it('lists and searches attendees, then exports CSV', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    const { tickets } = await buyTickets(attendee, event, 1);
    await request(app)
      .post('/api/checkin')
      .set(auth(organizer.token))
      .send({ qrToken: tickets[0].qrToken, eventId: event.id });

    const list = await request(app)
      .get(`/api/events/${event.id}/attendees?search=${encodeURIComponent(attendee.email)}&status=ALL`)
      .set(auth(organizer.token));
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBeGreaterThanOrEqual(1);
    expect(list.body.items[0].booking.user.email).toBe(attendee.email);
    expect(list.body.items[0].status).toBe('USED');

    const csv = await request(app)
      .get(`/api/events/${event.id}/attendees/export.csv`)
      .set(auth(organizer.token));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(attendee.email);

    const forbidden = await request(app)
      .get(`/api/events/${event.id}/attendees/export.csv`)
      .set(auth(attendee.token));
    expect(forbidden.status).toBe(403);
  });

  it('returns admin stats and blocks self role changes', async () => {
    const stats = await request(app).get('/api/admin/stats').set(auth(admin.token));
    expect(stats.status).toBe(200);
    expect(stats.body.users.total).toBeGreaterThan(0);
    expect(stats.body.users.byRole.ADMIN).toBeGreaterThanOrEqual(1);
    expect(stats.body.events.total).toBeGreaterThan(0);

    const self = await request(app)
      .patch(`/api/admin/users/${admin.id}`)
      .set(auth(admin.token))
      .send({ role: 'ATTENDEE' });
    expect(self.status).toBe(400);
    expect(self.body.error.code).toBe('SELF_CHANGE');
  });

  it('deactivates an account and blocks its login', async () => {
    const victim = await makeUser('deactivate@test.local', 'ATTENDEE');
    const before = await request(app)
      .post('/api/auth/login')
      .send({ email: victim.email, password: PASSWORD });
    expect(before.status).toBe(200);

    const res = await request(app)
      .patch(`/api/admin/users/${victim.id}`)
      .set(auth(admin.token))
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.user.isActive).toBe(false);

    const after = await request(app)
      .post('/api/auth/login')
      .send({ email: victim.email, password: PASSWORD });
    expect(after.status).toBe(401);
  });
});

describe('notifications', () => {
  it('creates booking notifications and marks them read', async () => {
    const event = await makeEvent({ organizerId: organizer.id });
    await buyTickets(attendee, event, 1);

    const list = await request(app).get('/api/notifications').set(auth(attendee.token));
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBeGreaterThanOrEqual(1);
    expect(list.body.unread).toBeGreaterThanOrEqual(1);

    const read = await request(app)
      .post('/api/notifications/read-all')
      .set(auth(attendee.token));
    expect(read.status).toBe(200);

    const after = await request(app).get('/api/notifications').set(auth(attendee.token));
    expect(after.body.unread).toBe(0);
  });
});

describe('overbooking under concurrency', () => {
  it('never sells more than the remaining stock when 20 buyers race for 5 tickets', async () => {
    const event = await makeEvent({
      organizerId: organizer.id,
      title: 'Last Five Tickets',
      quantity: 5,
      capacity: 5,
      maxPerOrder: 6,
    });

    const attempts = await Promise.all(
      Array.from({ length: 20 }, () => hold(attendee, event, 1)),
    );

    const created = attempts.filter((r) => r.status === 201);
    const rejected = attempts.filter((r) => r.status === 409);
    expect(created).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    expect(rejected.every((r) => r.body.error.code === 'SOLD_OUT')).toBe(true);
    expect(attempts.every((r) => r.status === 201 || r.status === 409)).toBe(true);

    const type = await prisma.ticketType.findUniqueOrThrow({ where: { id: event.typeId } });
    expect(type.sold + type.held).toBe(5);
    expect(type.sold + type.held).toBeLessThanOrEqual(type.quantity);

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.body.event.ticketTypes[0].available).toBe(0);
    expect(detail.body.event.soldOut).toBe(true);
  });
});
