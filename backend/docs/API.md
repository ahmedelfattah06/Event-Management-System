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
