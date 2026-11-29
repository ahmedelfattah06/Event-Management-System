# EMS API reference

Base URL: `http://localhost:4000/api`

All responses are JSON unless noted. Errors use a single shape:

```json
{ "error": { "code": "SOLD_OUT", "message": "Not enough tickets left.", "details": [] } }
```

Authentication is a Bearer JWT (`Authorization: Bearer <token>`) valid for 7 days.
Roles are `ATTENDEE`, `ORGANIZER`, `STAFF`, `ADMIN`.

## Auth

| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | public | `{ name, email, password, role?, phone?, organizationName? }`. Organizers start unapproved. |
| POST | `/auth/login` | public | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | any signed-in | Current user |
| PATCH | `/auth/me` | any signed-in | `{ name?, phone? }` |
| POST | `/auth/forgot-password` | public | `{ email }`. In non-production returns `devResetToken`. |
| POST | `/auth/reset-password` | public | `{ token, password }` |

## Public events

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/events` | public | Query: `search`, `category`, `location`, `dateFrom`, `dateTo`, `maxPrice`, `sort` (`date`, `priceAsc`, `priceDesc`, `newest`), `page`, `limit`. Returns `{ items, total, page, limit, totalPages }`. Only `PUBLISHED` events. |
| GET | `/events/:id` | public | Published event with `ticketTypes[]` and per-type `available`. |

## Organizer

Every route below requires `ORGANIZER` or `ADMIN`. Organizers can only touch their own events; admins can touch any event.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/organizer/overview` | KPIs + upcoming events for the signed-in organizer |
| GET | `/organizer/events` | All events owned by the organizer |
| POST | `/events` | Create a `DRAFT` event |
| GET | `/events/:id/manage` | Full editable event |
| PATCH | `/events/:id` | Update fields. Capacity cannot drop below allocated ticket quantities. |
| DELETE | `/events/:id` | Delete a draft with no sales |
| POST | `/events/:id/publish` | `DRAFT` → `PUBLISHED`, or `PENDING_APPROVAL` if the organizer is not approved. Requires at least one ticket type. |
| POST | `/events/:id/cancel` | Cancel event and refund confirmed bookings |
| POST | `/events/:id/image` | `multipart/form-data` field `image` (JPEG/PNG/WebP, ≤ 5 MB) |
| GET/POST | `/events/:id/ticket-types` | List / add a ticket type |
| PATCH/DELETE | `/events/:id/ticket-types/:ticketTypeId` | Edit / remove. Cannot shrink below sold + held. |
| GET/POST | `/events/:id/staff` | List / assign gate staff by `{ email }` |
| DELETE | `/events/:id/staff/:userId` | Unassign staff |
| GET | `/events/:id/dashboard` | Totals, sales by day, ticket-type split, check-ins by hour, recent activity |
| GET | `/events/:id/attendees` | Query: `search`, `status` (`ALL`, `VALID`, `USED`, `CANCELLED`), `page`, `limit` |
| GET | `/events/:id/attendees/export.csv` | CSV download |

## Bookings and payments

Requires `ATTENDEE`, `ORGANIZER`, or `ADMIN`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/bookings` | `{ eventId, items: [{ ticketTypeId, quantity }] }`. Atomically holds stock for 10 minutes. Free orders confirm immediately and issue tickets. |
| GET | `/bookings/mine` | Current user's bookings |
| GET | `/bookings/:id` | Booking with items, payment, tickets, event |
| POST | `/bookings/:id/cancel` | Releases a hold, or refunds a confirmed booking inside the refund window |
| POST | `/payments/checkout` | `{ bookingId, cardNumber, expiry, cvc, name }`. Simulated gateway. |

Test cards:

- `4242 4242 4242 4242` — success
- `4000 0000 0000 0002` — declined (the hold survives; retry with another card)

## Tickets

Any signed-in user can list their own tickets. A ticket is visible to its owner, the event organizer, assigned staff, and admins.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/tickets/mine` | `{ tickets }` |
| GET | `/tickets/:id` | Ticket + `qrToken`, `qrDataUrl` (PNG data URL) |
| GET | `/tickets/:id/pdf` | A5 PDF ticket with QR |
| GET | `/tickets/:id/calendar.ics` | Calendar event |

## Check-in

Requires `STAFF`, `ORGANIZER`, or `ADMIN`, and permission for the event: the organizer, assigned staff, or an admin. The event must be `PUBLISHED` and currently active.

| Method | Path | Body |
| --- | --- | --- |
| POST | `/checkin` | `{ qrToken, eventId }` — scan result |
| POST | `/checkin/manual` | `{ eventId, ticketCode? , email? }` — exactly one lookup |
| GET | `/staff/events` | `STAFF` only; events assigned to the signed-in staff member |

Check-in results always return HTTP 200 with a `code`:

`GRANTED`, `ALREADY_USED`, `INVALID`, `WRONG_EVENT`, `CANCELLED`, `EVENT_NOT_ACTIVE`.

Check-in is idempotent under concurrency: the attendance row has a unique `ticketId`, so exactly one simultaneous scan is granted.

## Notifications

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/notifications` | `{ items, unread }` |
| POST | `/notifications/:id/read` | Mark one read |
| POST | `/notifications/read-all` | Mark all read |

## Admin

Requires `ADMIN`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/stats` | Users by role, events by status, tickets sold, revenue, confirmed bookings, pending queues |
| GET | `/admin/users` | Query: `search`, `role` |
| PATCH | `/admin/users/:id` | `{ role?, isActive?, isApproved? }`. Cannot change your own role or deactivate yourself. |
| GET | `/admin/organizers/pending` | Organizers awaiting approval |
| GET | `/admin/events` | Query: `status`, `search` |
| POST | `/admin/events/:id/approve` | `PENDING_APPROVAL` → `PUBLISHED` |
| POST | `/admin/events/:id/unpublish` | `PUBLISHED` → `DRAFT` |

## Health

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | `{ status: "ok", uptime, database: "up" }` |

## Common error codes

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Zod validation failed; `details` lists fields |
| `UNAUTHORIZED` | 401 | Missing, invalid, or expired token; bad credentials |
| `FORBIDDEN` | 403 | Authenticated but not allowed |
| `NOT_FOUND` | 404 | Unknown route or record |
| `EMAIL_TAKEN` | 400 | Registration email already exists |
| `START_IN_PAST` | 400 | Event start must be in the future |
| `CAPACITY_EXCEEDED` | 400 | Ticket quantities exceed event capacity |
| `CAPACITY_TOO_SMALL` | 400 | New capacity is below allocated tickets |
| `QUANTITY_TOO_SMALL` | 400 | New quantity is below sold + held |
| `NO_TICKET_TYPES` | 400 | Publish attempted without tickets |
| `EVENT_NOT_ON_SALE` | 400 | Event is not published |
| `SALE_ENDED` / `SALE_NOT_STARTED` | 400 | Outside the sale window |
| `MAX_PER_ORDER` | 400 | Quantity above the per-order limit |
| `SOLD_OUT` | 409 | Not enough remaining stock |
| `TICKETS_IN_USE` | 409 | Cannot delete a ticket type with sales |
| `CARD_DECLINED` | 402 | Simulated card decline |
| `BOOKING_EXPIRED` | 410 | 10-minute hold expired |
| `REFUND_WINDOW_CLOSED` | 400 | Past the event's refund deadline |
| `SELF_CHANGE` | 400 | Admin tried to change their own role or deactivate themselves |
| `RATE_LIMITED` | 429 | Auth/checkout rate limit hit |
| `UPLOAD_ERROR` | 400 | Invalid image upload |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

## Request and response examples

Bodies are trimmed to the fields that matter; timestamps are ISO-8601 UTC. Every protected
call sends `Authorization: Bearer <token>`.

### Auth

`POST /auth/register`

```http
POST /api/auth/register
Content-Type: application/json

{ "name": "Amira Hassan", "email": "amira@example.com", "password": "Pass@1234", "role": "ATTENDEE" }
```

```json
201 Created
{
  "user": {
    "id": "usr_01",
    "name": "Amira Hassan",
    "email": "amira@example.com",
    "phone": null,
    "role": "ATTENDEE",
    "isActive": true,
    "isApproved": true,
    "organizationName": null,
    "createdAt": "2026-11-29T16:00:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIs…"
}
```

`POST /auth/login` — same response shape (`{ user, token }`). `GET /auth/me` → `{ user }`.
`PATCH /auth/me` accepts `{ name?, phone?, organizationName? }` → `{ user }`.

`POST /auth/forgot-password`

```json
{ "sent": true, "devResetToken": "9f2c…" }
```

`devResetToken` is present only outside production. `POST /auth/reset-password` with
`{ token, password }` → `{ "reset": true }`.

### Public events

`GET /events?search=jazz&category=concert&page=1&limit=12&sort=date`

```json
{
  "items": [
    {
      "id": "evt_01",
      "title": "Cairo Jazz Festival · مهرجان القاهرة للجاز",
      "category": "concert",
      "location": "Cairo Opera House, Cairo",
      "startAt": "2026-12-12T18:00:00.000Z",
      "endAt": "2026-12-12T23:00:00.000Z",
      "capacity": 650,
      "imageUrl": "http://localhost:4000/uploads/seed-jazz.svg",
      "status": "PUBLISHED",
      "minPrice": 250,
      "availability": 560,
      "soldOut": false,
      "isFree": false,
      "ticketTypes": [
        { "id": "tt_01", "name": "General admission", "price": 450, "quantity": 400, "sold": 0, "held": 0, "available": 400, "saleEnd": "2026-12-12T16:00:00.000Z" }
      ]
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 12,
  "totalPages": 1
}
```

`GET /events/:id` → `{ "event": { …same decorated shape… } }`; a non-published or unknown
id returns `404 NOT_FOUND`.

### Organizer

| Request | Success response |
| --- | --- |
| `GET /organizer/overview` | `{ events, published, drafts, pendingApproval, ticketsSold, revenue, payments, bookings, checkedIn, capacity, occupancyPercent, upcoming[] }` |
| `GET /organizer/events` | `{ "events": [ …decorated events… ] }` |
| `POST /events` `{ title, description, category, location, startAt, endAt, capacity, refundable?, refundDeadlineHours? }` | `201 { "event": { "id": "evt_02", "status": "DRAFT", … } }` |
| `GET /events/:id/manage` | `{ "event": { …event, ticketTypes, stats: { sold, checkedIn, revenue } } }` |
| `PATCH /events/:id` | `{ "event": { …updated… } }` |
| `DELETE /events/:id` | `{ "deleted": true }` — drafts with no sales only, otherwise `409` |
| `POST /events/:id/publish` | `{ "event": { "status": "PUBLISHED" } }` or `PENDING_APPROVAL` |
| `POST /events/:id/cancel` | `{ "cancelled": true }` (cancels bookings, refunds payments, emails attendees) |
| `POST /events/:id/image` multipart field `image` | `{ "imageUrl": "http://localhost:4000/uploads/1764…png", "event": { … } }` |
| `GET/POST /events/:id/ticket-types` | `{ "ticketTypes": [ … ] }` / `201 { "ticketType": { … } }` |
| `PATCH/DELETE /events/:id/ticket-types/:ticketTypeId` | `{ "ticketType": { … } }` / `{ "deleted": true }` |
| `GET/POST /events/:id/staff` | `{ "staff": [ { "id", "name", "email", "role" } ] }` / `201 { "staff": { … } }` |
| `DELETE /events/:id/staff/:userId` | `{ "removed": true }` |
| `GET /events/:id/dashboard` | see below |
| `GET /events/:id/attendees?search=&status=ALL&page=1&limit=20` | `{ items, total, page, limit, totalPages }` |
| `GET /events/:id/attendees/export.csv` | `text/csv` with a UTF-8 BOM and `Content-Disposition: attachment` |

Ticket type create body:

```json
{
  "name": "VIP terrace",
  "price": 1200,
  "quantity": 150,
  "saleStart": "2026-11-01T00:00:00.000Z",
  "saleEnd": "2026-12-12T16:00:00.000Z",
  "maxPerOrder": 4
}
```

Dashboard response (trimmed):

```json
{
  "event": { "id": "evt_01", "title": "Cairo Jazz Festival", "status": "PUBLISHED", "capacity": 650, "startAt": "2026-12-12T18:00:00.000Z" },
  "totals": { "ticketsSold": 87, "revenue": 104400, "occupancyPercent": 13, "checkedIn": 12, "checkInPercent": 14, "pendingBookings": 2, "confirmedBookings": 40 },
  "salesByDay": [ { "date": "2026-11-16", "tickets": 0, "revenue": 0 } ],
  "byTicketType": [ { "name": "General admission", "sold": 60, "revenue": 27000, "quantity": 400 } ],
  "checkInsByHour": [ { "hour": 0, "count": 0 } ],
  "recentBookings": [ { "id": "bkg_1", "name": "Amira Hassan", "email": "attendee1@ems.com", "total": 2400, "status": "CONFIRMED", "createdAt": "2026-11-29T15:00:00.000Z", "tickets": 2 } ],
  "latestCheckIns": [ { "id": "att_1", "name": "Amira Hassan", "ticketType": "VIP terrace", "ticketCode": "EMS-evt_01-A7K2Q9", "checkInTime": "2026-12-12T19:41:08.000Z", "method": "QR", "staff": "Hassan Ali" } ]
}
```

### Bookings, payment and tickets

`POST /bookings`

```json
{ "eventId": "evt_01", "items": [ { "ticketTypeId": "tt_01", "quantity": 2 } ] }
```

```json
201 Created
{ "booking": { "id": "bkg_9f2c", "status": "PENDING", "totalAmount": 900, "expiresAt": "2026-11-29T16:10:00.000Z", "items": [ … ], "event": { … }, "payment": null, "tickets": [] } }
```

A free order (`totalAmount = 0`) returns the same shape with `status: "CONFIRMED"` and the
issued `tickets` already populated.

`GET /bookings/mine` → `{ "bookings": [ … ] }`. `GET /bookings/:id` → `{ "booking": { … } }`
(owner, event organizer or admin only). `POST /bookings/:id/cancel` →
`{ "cancelled": true, "refunded": true|false }`. Errors: `SOLD_OUT` (409), `MAX_PER_ORDER`
(400), `SALE_NOT_STARTED`/`SALE_ENDED` (400), `BOOKING_EXPIRED` (410),
`REFUND_WINDOW_CLOSED`/`NOT_REFUNDABLE` (400).

`POST /payments/checkout`

```json
{ "bookingId": "bkg_9f2c", "cardNumber": "4242424242424242", "expiry": "12/40", "cvc": "123", "name": "Amira Hassan" }
```

```json
200 OK
{ "status": "SUCCESS", "booking": { "id": "bkg_9f2c", "status": "CONFIRMED", "tickets": [ { "ticketCode": "EMS-evt_01-A7K2Q9", "qrToken": "eyJ0aWNrZXRJZCI6…" } ] } }
```

Declined card:

```json
402 Payment Required
{ "error": { "code": "CARD_DECLINED", "message": "The card was declined. Try another card — the hold stays open for 10 minutes.", "details": { "status": "FAILED", "last4": "0002" } } }
```

`GET /tickets/mine` → `{ "tickets": [ … ] }`. `GET /tickets/:id` → `{ "ticket": { …,
"qrToken": "…", "qrDataUrl": "data:image/png;base64,…" } }`. `GET /tickets/:id/pdf` and
`GET /tickets/:id/calendar.ics` return `application/pdf` and `text/calendar` attachments.

### Check-in and staff

```http
POST /api/checkin
{ "qrToken": "eyJ0aWNrZXRJZCI6…", "eventId": "evt_01" }
```

```json
200 OK
{ "code": "GRANTED", "message": "Welcome, Amira Hassan.", "holderName": "Amira Hassan", "ticketType": "VIP terrace", "ticketCode": "EMS-evt_01-A7K2Q9" }
```

Already used includes the earlier time:

```json
{ "code": "ALREADY_USED", "message": "This ticket has already entered.", "holderName": "Amira Hassan", "ticketType": "VIP terrace", "ticketCode": "EMS-evt_01-A7K2Q9", "checkedInAt": "2026-12-12T19:41:08.000Z" }
```

`POST /checkin/manual` accepts `{ eventId, ticketCode }` or `{ eventId, email }` and returns
the same result codes. `GET /staff/events` → `{ "events": [ { "id", "title", "location",
"startAt", "endAt", "status", "imageUrl", "sold", "checkedIn" } ] }`.

### Notifications and admin

`GET /notifications` → `{ "items": [ { "id", "type", "message", "link", "isRead",
"sentAt" } ], "unread": 3 }`. `POST /notifications/:id/read` and
`POST /notifications/read-all` → `{ "read": true }`.

`GET /admin/stats`:

```json
{
  "users": { "total": 10, "byRole": { "ADMIN": 1, "ORGANIZER": 2, "STAFF": 2, "ATTENDEE": 5 } },
  "events": { "total": 9, "byStatus": { "PUBLISHED": 7, "DRAFT": 1, "PENDING_APPROVAL": 1 } },
  "ticketsSold": 140,
  "revenue": 168000,
  "confirmedBookings": 63,
  "pendingOrganizers": 1,
  "pendingEvents": 1
}
```

`GET /admin/users?search=&role=` → `{ "users": [ … ] }`. `PATCH /admin/users/:id` with
`{ role?, isActive?, isApproved? }` → `{ "user": { … } }`; changing your own role or
deactivating yourself returns `400 SELF_CHANGE`.

`GET /admin/organizers/pending` → `{ "organizers": [ … each with a _count.events field ] }`.
`GET /admin/events?status=&search=` → `{ "events": [ … ] }`.
`POST /admin/events/:id/approve` → `{ "event": { "status": "PUBLISHED" } }`;
`POST /admin/events/:id/unpublish` → `{ "event": { "status": "DRAFT" } }`.

### Health

```json
GET /health

{ "status": "ok", "uptime": 128, "database": "up" }
```

`/api/health` is a lightweight liveness check that does not touch the database.
