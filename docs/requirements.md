# Software requirements specification — EMS

This document describes the requirements actually implemented by the EMS monorepo
(`backend/`, `frontend/`). It is the requirements baseline for the Jira epics in
`EMS_Jira_Import.csv` and is verified against the routes, services and tests in the
repository.

## 1. Purpose and scope

EMS ("the box office") is a web platform where organizers publish events and ticket types,
attendees search events, hold and pay for tickets, and receive one signed QR ticket per
seat. Gate staff scan those QR codes to admit people, and organizers watch sales and
attendance dashboards. Admins approve organizers and events, moderate content and manage
accounts. Payment is simulated; email uses SMTP when configured and otherwise writes to
`backend/outbox`.

**In scope:** the four roles, event and ticket-type management, concurrency-safe holds,
simulated payment and refunds, QR issuing, PDF/ICS tickets, check-in, dashboards and CSV
export, notifications, English + Arabic with RTL, light and dark themes, responsive web.

**Out of scope:** real card processing or storage, seat-map selection, waitlists, automatic
event completion by admin action (a cron job does it), mobile native apps, multi-currency,
and third-party identity providers.

## 2. Actors and stakeholders

| Actor | Description | Main capabilities |
| --- | --- | --- |
| Visitor | Not signed in | Browse and search published events, read details, register, sign in, reset password |
| Attendee | `ATTENDEE` | Book and pay, keep tickets, download PDF/ICS, cancel inside policy, profile, notifications |
| Organizer | `ORGANIZER` (approval flag) | Create/edit/publish/cancel own events, ticket types, poster, gate staff, dashboard, attendee list and CSV, manual check-in |
| Gate staff | `STAFF` | Scanner for assigned events, QR and manual check-in, live gate counter |
| Admin | `ADMIN` | Approve organizers and events, unpublish events, manage users and roles, global stats, scanner at any event |
| Payment gateway | External, simulated | Card success/decline result; no card data stored |
| Email service | External, optional | Welcome, reset, ticket/PDF, cancellation and event-cancelled mail |
| Course stakeholders | Team, instructor | Requirements, UML, Jira backlog, report and demo |

## 3. Functional requirements

Each requirement is testable and traces to routes and automated tests in section 7.

### FR-1 Accounts and access

| ID | Requirement |
| --- | --- |
| FR-1.1 | A visitor can register as an attendee or organizer with name, email, password and optional phone/organization. New organizers are created unapproved. |
| FR-1.2 | Email is unique; duplicate registration returns `EMAIL_TAKEN`. |
| FR-1.3 | Passwords are hashed with bcrypt (cost 10) and must be at least 8 characters with a letter and a number. |
| FR-1.4 | Login returns a Bearer JWT (7 days) and the public user object; wrong credentials return `UNAUTHORIZED`. |
| FR-1.5 | A signed-in user can read and update their name, phone and organization name. Password hashes are never returned. |
| FR-1.6 | Forgot-password issues a one-hour token; outside production the token is returned for testing; reset validates the token. |
| FR-1.7 | Every protected endpoint authenticates the JWT and enforces role/ownership server-side, returning 401/403 as appropriate. Deactivated accounts are blocked immediately. |
| FR-1.8 | Admins can list/search users, change roles, approve organizers and activate/deactivate accounts, but cannot change their own role or deactivate themselves. |

### FR-2 Events and ticket types

| ID | Requirement |
| --- | --- |
| FR-2.1 | An organizer creates a `DRAFT` event with title, description, category, location, start/end, capacity, refundability and refund deadline. |
| FR-2.2 | Validation: `startAt` in the future, `endAt > startAt`, capacity >= sum of ticket quantities, price >= 0. |
| FR-2.3 | An organizer can edit or delete their own draft (delete only while unsold), cancel a published event, and upload a JPEG/PNG/WebP poster up to 5 MB. |
| FR-2.4 | Ticket types have name, price (0 allowed), quantity, sale window and per-order limit; quantity cannot drop below `sold + held`. |
| FR-2.5 | Publishing an approved organizer's event makes it `PUBLISHED`; an unapproved organizer's event becomes `PENDING_APPROVAL`. Publication requires at least one ticket type. |
| FR-2.6 | An admin approves `PENDING_APPROVAL` events to `PUBLISHED`, unpublishes published events to `DRAFT`, and can moderate any event. |
| FR-2.7 | Public search filters published, not-ended events by text, category, city/location, date range, min/max price, and sorts by date, price or newest, paginated. Each event exposes minimum price, availability, `soldOut` and ticket-type availability. |
| FR-2.8 | Event detail exposes description, venue, map link, organizer, refund policy and live ticket availability. |

### FR-3 Booking, holds and payment

| ID | Requirement |
| --- | --- |
| FR-3.1 | `POST /bookings` runs in one transaction: event is `PUBLISHED` and not started, sale window open, quantity <= per-order limit, and stock available. |
| FR-3.2 | Stock is reserved with a conditional update (`quantity - sold - held >= qty`); the affected-row count decides success, so parallel requests cannot oversell. |
| FR-3.3 | A paid booking is `PENDING` with `expiresAt = now + 10 minutes`; free orders confirm and issue tickets immediately. |
| FR-3.4 | A cron job every minute expires overdue holds and releases stock; reads also expire lazily. Cancelling a hold releases stock. |
| FR-3.5 | Checkout accepts a 16-digit simulated card, stores only `last4` and a transaction reference, and rejects invalid formats with `VALIDATION_ERROR`. |
| FR-3.6 | `4242424242424242` (and other valid cards) succeed; `4000000000000002` is declined with `CARD_DECLINED` and the hold survives for retry. |
| FR-3.7 | On success, in one transaction: payment `SUCCESS`, booking `CONFIRMED`, `held → sold`, one ticket per unit, then notification and confirmation email (async). |
| FR-3.8 | A confirmed booking can be cancelled only if the event is refundable and the refund deadline has not passed; tickets become `CANCELLED`, `sold` is decremented, payment becomes `REFUNDED`, and the attendee is notified and emailed. |
| FR-3.9 | Cancelling an event cancels its confirmed bookings and refunds their successful payments, notifying attendees. |

### FR-4 Tickets and QR

| ID | Requirement |
| --- | --- |
| FR-4.1 | Each ticket has a unique `ticketCode` (`EMS-<eventId>-<random6>`) and a unique `qrToken`. |
| FR-4.2 | `qrToken = base64url(ticketId + "." + 16 random bytes) + "." + HMAC-SHA256(signature)` using `QR_SECRET`; the QR image contains only that token. |
| FR-4.3 | Ticket payloads never contain personal data; the scanner resolves the ticket server-side after verifying the signature. |
| FR-4.4 | Attendees list their tickets and open one with a QR PNG data URL, download an A5 PDF ticket, and download an `.ics` calendar file. |
| FR-4.5 | A ticket is visible to its owner, the event organizer and admins; assigned staff use check-in rather than ticket detail. |
| FR-4.6 | Ticket emails attach the PDF(s) and are written to `backend/outbox` when SMTP is not configured. |

### FR-5 Check-in and gate staff

| ID | Requirement |
| --- | --- |
| FR-5.1 | `POST /checkin` verifies the QR signature first, then checks permission for the event, event status, ticket existence, event match, cancellation and prior attendance. |
| FR-5.2 | Result codes are `GRANTED`, `ALREADY_USED` (with previous time), `INVALID`, `WRONG_EVENT`, `CANCELLED`, `EVENT_NOT_ACTIVE`; responses are HTTP 200 with the code. |
| FR-5.3 | A grant flips the ticket to `USED` and creates the unique attendance row in one transaction; concurrent scans produce exactly one `GRANTED`. |
| FR-5.4 | `POST /checkin/manual` accepts a ticket code (case-insensitive) or an attendee email. |
| FR-5.5 | Only the event organizer, assigned staff or an admin may scan; staff see only assigned events via `GET /staff/events`. |
| FR-5.6 | The scanner is mobile-first with camera or manual entry, a live checked-in/sold counter, last scans, and a full-screen green/amber/red result. |

### FR-6 Dashboards, admin and notifications

| ID | Requirement |
| --- | --- |
| FR-6.1 | `GET /events/:id/dashboard` returns totals, 14-day sales, ticket-type split, check-ins by hour, recent bookings and latest check-ins, refreshed every 10 s in the UI. |
| FR-6.2 | `GET /events/:id/attendees` supports search and status filter with pagination; `export.csv` downloads the full attendee list. |
| FR-6.3 | `GET /organizer/overview` returns the organizer's event counts, tickets sold, revenue, bookings, check-ins, capacity and occupancy plus upcoming events. |
| FR-6.4 | `GET /admin/stats` returns users by role, events by status, tickets sold, revenue, confirmed bookings and pending queues. |
| FR-6.5 | Notifications are created for booking/payment/cancellation and admin events; a user lists them and marks one or all read. |
| FR-6.6 | Every list/dashboard UI has loading, empty and error states, and actions are guarded by role-aware routes. |

## 4. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-1 Security | Helmet headers, CORS restricted to `FRONTEND_URL` in production, rate limits on `/auth` and `/checkin`, bcrypt cost >= 10, JWT Bearer auth, ownership checks on every resource, signed QR tokens, no card data stored. Uploads are restricted to JPEG/PNG/WebP and served with `nosniff`. |
| NFR-2 Data integrity | Holds, payments and check-ins run in transactions; `sold + held <= quantity` is enforced by conditional SQL; `Payment.bookingId` and `Attendance.ticketId` are unique. |
| NFR-3 Performance | Indexed foreign keys and status columns; pagination on public events and attendees; dashboards aggregate in parallel; React Query caches and polls only the live dashboard and notifications. |
| NFR-4 Availability | The API fails health checks with 503 when the database is unreachable; expired holds are reclaimed by cron and lazily; mail failures never block a booking. |
| NFR-5 Usability | Responsive 360–1920 px, touch targets >= 44 px, visible focus rings, labelled forms, `prefers-reduced-motion`, loading/empty/error states. |
| NFR-6 Internationalization | English and Arabic, full RTL with logical CSS properties, localized dates/numbers/currency, language and theme persisted in localStorage; `npm run check:i18n` guards key parity. |
| NFR-7 Accessibility | Semantic landmarks, ARIA labels on icon-only controls, status conveyed by word plus colour, dialog focus handling, `role="alert"` errors. |
| NFR-8 Maintainability | Routes → controllers → services → Prisma; validated inputs with Zod; strict TypeScript; central error middleware; no business rules in routes. |
| NFR-9 Portability | SQLite by default, PostgreSQL by changing the Prisma provider and URL; Docker Compose runs the Postgres path. |
| NFR-10 Observability | Morgan request logs outside tests, structured error responses with codes, health endpoint with database probe, outbox files when SMTP is absent. |

## 5. Business rules

| ID | Rule |
| --- | --- |
| BR-1 | A paid order holds stock for 10 minutes; `expiresAt` is set when the booking is created. |
| BR-2 | `sold` and `held` live on `TicketType`; confirming moves `held → sold`, cancelling or expiring moves stock back. |
| BR-3 | One payment row per booking. A decline stores `FAILED`; a retry upserts the same row to `SUCCESS`. |
| BR-4 | QR payloads are signed with HMAC-SHA256; a tampered signature is `INVALID`. |
| BR-5 | One attendance row per ticket. Concurrent scans yield one `GRANTED`; the rest `ALREADY_USED`. A valid ticket at the wrong event is `WRONG_EVENT`. |
| BR-6 | Only the organizer, assigned staff or an admin may scan, and only while the event is `PUBLISHED`. |
| BR-7 | Refunds are allowed only if the event is refundable and now < `startAt - refundDeadlineHours`; otherwise `REFUND_WINDOW_CLOSED`. |
| BR-8 | Unapproved organizers publish to `PENDING_APPROVAL`; admin approval publishes; admin unpublish returns to `DRAFT`. |
| BR-9 | Ticket-type quantity cannot drop below `sold + held`; event capacity cannot drop below allocated quantities. |
| BR-10 | Admins cannot change their own role or deactivate themselves (`SELF_CHANGE`). |
| BR-11 | A daily cron marks published events whose `endAt` passed as `COMPLETED`. |
| BR-12 | JWT is stateless: deactivation blocks new logins immediately, while an issued token stays valid until it expires (7 days). |

## 6. User stories

| ID | Story | Priority | Implemented by |
| --- | --- | --- | --- |
| US-1 | As a visitor I want to browse and filter events so that I can find something to attend. | Must | `GET /events`, `EventsPage` |
| US-2 | As an attendee I want to book and pay for tickets with a countdown so that my seats are secured. | Must | `POST /bookings`, `POST /payments/checkout`, `CheckoutPage` |
| US-3 | As an attendee I want a signed QR ticket, a PDF and a calendar file so that I can enter and plan. | Must | `GET /tickets/:id`, `/pdf`, `/calendar.ics`, `TicketDetailPage` |
| US-4 | As an attendee I want to cancel inside the refund window so that I get my money back. | Must | `POST /bookings/:id/cancel`, `BookingDetailPage` |
| US-5 | As an organizer I want to create an event with ticket types, a poster and gate staff so that it is ready to sell. | Must | `POST /events`, `/ticket-types`, `/image`, `/staff`, `EventWizardPage` |
| US-6 | As an organizer I want sales and attendance dashboards so that I can run the event. | Must | `GET /events/:id/dashboard`, `EventDashboardPage` |
| US-7 | As an organizer I want to search and export attendees so that the gate list is ready offline. | Should | `GET /events/:id/attendees`, `export.csv`, `AttendeesPage` |
| US-8 | As gate staff I want a fast scanner with clear results so that queues keep moving. | Must | `POST /checkin`, `/checkin/manual`, `ScannerPage` |
| US-9 | As an admin I want to approve organizers and events so that only legitimate events go live. | Must | `/admin/organizers/pending`, `/admin/events/:id/approve`, `AdminApprovalsPage` |
| US-10 | As a user I want English or Arabic, light or dark, on any screen so that the product fits me. | Must | `i18n.ts`, `ThemeContext`, RTL layout, `check:i18n` |

## 7. Traceability

| Requirement | API | Frontend | Automated coverage |
| --- | --- | --- | --- |
| FR-1 | `/auth/register`, `/auth/login`, `/auth/me`, `/auth/reset-password`, `/admin/users/:id` | Login, Register, Forgot/Reset, Profile, Admin users | authentication, RBAC, admin tests |
| FR-2 | `/events`, `/events/:id`, `/events/:id/ticket-types`, `/events/:id/image`, `/events/:id/publish`, `/admin/events/:id/*` | Home, Events, Event details, wizard, admin events | event lifecycle, public discovery |
| FR-3 | `/bookings`, `/bookings/:id/cancel`, `/payments/checkout` | Checkout, Booking detail, My tickets | booking holds, payments, cancellation, overbooking race |
| FR-4 | `/tickets/mine`, `/tickets/:id`, `/tickets/:id/pdf`, `/tickets/:id/calendar.ics` | Ticket detail, confirmation | QR data/PDF/ICS, tampered QR |
| FR-5 | `/checkin`, `/checkin/manual`, `/staff/events` | Scanner | concurrent scans, wrong event, staff permissions |
| FR-6 | `/events/:id/dashboard`, `/events/:id/attendees`, `/organizer/overview`, `/admin/stats`, `/notifications` | Dashboards, attendees, admin overview, notifications | dashboards and exports, notifications, admin stats |
| NFR-6 | — | `locales/en.json`, `locales/ar.json` | `npm run check:i18n` |
| NFR-8 | — | — | `npm test` (46 API, 14 UI) and `npm run build` |

## 8. Assumptions and constraints

- Payment is simulated; the decline card is fixed; only the last four digits are stored.
- Email is optional; without SMTP, messages are written to `backend/outbox` and logged.
- Seeded posters are locally generated SVGs so the repo is self-contained; user uploads are
  restricted to JPEG, PNG and WebP.
- One currency (EGP) stored as a float for demo simplicity.
- SQLite is the default; the schema and queries remain PostgreSQL-compatible.
- Event completion is automatic via a daily cron; the demo does not model seating or
  physical gates.
- The scanner uses the browser camera via `html5-qrcode`; manual entry always works.
- Lighthouse scores are not enforced by CI; accessibility is covered by manual review,
  component tests and the design checklist.

## 9. Jira epic mapping

| Epic | Covered by |
| --- | --- |
| 1 — Project documentation and analysis | this document, `docs/test-cases.md`, `README.md` |
| 2 — UML diagrams | `docs/uml/` and the rendered package in `docs/uml/diagrams/` |
| 3 — Project setup and tooling | monorepo scaffolding, Prisma schema/migration/seed, CI, Docker |
| 4 — User and authentication management | FR-1 |
| 5 — Event management | FR-2 |
| 6 — Ticket booking and payment | FR-3 |
| 7 — QR code and attendance | FR-4, FR-5 |
| 8 — Organizer dashboard and reports | FR-6 |
| 9 — UI/UX design | `docs/design-plan.md`, screenshots, design system |
| 10 — Testing, deployment and delivery | `backend/tests`, frontend tests, Docker Compose, CI, README |
