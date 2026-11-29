# EMS — the box office

A full-stack event management system for finding events, holding seats, paying, issuing
signed QR tickets, and scanning people in at the gate. Built as a monorepo with a
TypeScript/Express/Prisma API and a React 18 + Vite front end in English and Arabic.

The visual language is "the box office": ticket-shaped surfaces, real perforations and
semicircular notches, ink-blue and ultramarine on warm paper, marigold accents, and a
full-screen green/amber/red gate result. Every screen is responsive and supports light and
dark themes plus RTL.

![Home](docs/screenshots/01-home-desktop-en-light.png)

## Contents

- [What it does](#what-it-does)
- [Screens](#screens)
- [Stack](#stack)
- [Quick start](#quick-start)
- [Environment](#environment)
- [Seed accounts](#seed-accounts)
- [Business rules](#business-rules)
- [Requirements and test cases](#requirements-and-test-cases)
- [API](#api)
- [Tests](#tests)
- [Project layout](#project-layout)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Design system](#design-system)
- [Assumptions](#assumptions)

## What it does

**Attendees**

- Search and filter published events by text, category, city, date and price.
- Hold tickets for 10 minutes, then pay with a simulated card.
- Receive one signed QR ticket per seat, with a PDF and an `.ics` calendar file.
- See a live countdown on the hold, retry a declined card, and cancel inside the refund
  window.
- Keep every ticket and booking in one place, plus in-app notifications.

**Organizers**

- Create an event, upload a poster, and configure multiple ticket types with prices,
  quantities, sale windows and per-order limits.
- Publish directly when approved, or submit for admin approval.
- Assign gate staff by email.
- Watch a live dashboard: revenue, tickets sold, occupancy, check-in progress, sales by
  day, ticket-type split, recent bookings and latest scans.
- Search attendees and export a CSV.

**Gate staff**

- A dedicated full-screen scanner with camera or manual ticket-code/email entry.
- Clear `GRANTED`, `ALREADY_USED`, `INVALID`, `WRONG_EVENT`, `CANCELLED` and
  `EVENT_NOT_ACTIVE` results, with a session scan log.

**Admins**

- Approve organizer accounts and events.
- Unpublish events that break the rules.
- Change roles, deactivate accounts, and review platform statistics.
- Use the scanner at any event.

## Screens

| | |
| --- | --- |
| **Home** — the box office | **Event discovery** |
| ![Home](docs/screenshots/01-home-desktop-en-light.png) | ![Events](docs/screenshots/02-events-desktop-en-light.png) |
| **Event detail** | **Ticket with real notches** |
| ![Event](docs/screenshots/03-event-desktop-en-light.png) | ![Ticket](docs/screenshots/04-ticket-desktop-en-light.png) |
| **Checkout with hold timer** | **Tear-open confirmation** |
| ![Checkout](docs/screenshots/07-checkout-desktop-en-light.png) | ![Confirmation](docs/screenshots/10-confirmation-desktop-en-light.png) |
| **Organizer overview** | **Live event dashboard** |
| ![Organizer](docs/screenshots/05-organizer-desktop-en-light.png) | ![Dashboard](docs/screenshots/06-event-dashboard-desktop-en-light.png) |
| **Gate scanner** | **Admin overview** |
| ![Scanner](docs/screenshots/08-scanner-desktop-en-light.png) | ![Admin](docs/screenshots/09-admin-desktop-en-light.png) |

More: [mobile](docs/screenshots/11-home-mobile-en-light.png),
[Arabic](docs/screenshots/14-home-desktop-ar-light.png),
[Arabic ticket](docs/screenshots/16-ticket-desktop-ar-light.png),
[dark](docs/screenshots/17-home-desktop-en-dark.png),
[Arabic dark organizer](docs/screenshots/18-organizer-desktop-ar-dark.png).

## Stack

| Layer | Choice |
| --- | --- |
| Runtime | Node 20, TypeScript 5 |
| API | Express 4, Zod, JWT, bcryptjs, helmet, cors, express-rate-limit, morgan |
| Data | Prisma 6, SQLite by default, PostgreSQL-compatible schema |
| Tickets | qrcode, pdfkit, HMAC-SHA256 signed QR payloads, ICS generation |
| Jobs / mail | node-cron (hold expiry), nodemailer (SMTP or file outbox) |
| Uploads | multer (JPEG/PNG/WebP, 5 MB) |
| UI | React 18, Vite 6, React Router 6, TanStack Query 5 |
| Forms | React Hook Form + Zod |
| Styling | Tailwind CSS with CSS-variable palette, self-hosted fonts |
| Charts | Recharts |
| Scanning | html5-qrcode |
| i18n | i18next + react-i18next, English and Arabic with RTL |
| Tests | Vitest + Supertest (API), Vitest + Testing Library (UI) |

Fonts are self-hosted via `@fontsource`: Bricolage Grotesque (display), Plus Jakarta Sans
(body), IBM Plex Sans Arabic (Arabic). No runtime font CDN.

## Quick start

Requirements: Node 20+, npm 10+.

```bash
# from the repository root
npm run install:all

# backend: create the SQLite database, generate the client, seed demo data
npm run db:migrate --prefix backend
npm run db:seed --prefix backend

# run API (:4000) and web (:5173) together
npm run dev
```

Open <http://localhost:5173>. The API health check is
<http://localhost:4000/api/health>.

The backend reads `backend/.env`; copy `backend/.env.example` if it does not exist. The
frontend defaults to `http://localhost:4000/api`, so `frontend/.env` is optional.

### Useful scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API + web with hot reload |
| `npm run build` | Type-check and build both apps |
| `npm run test:all` | 46 API tests + 14 UI tests |
| `npm run check:i18n` | Verify every UI key exists in both English and Arabic |
| `npm run db:reset` | Drop, migrate and reseed the demo database |
| `npm test --prefix backend` | API suite only |
| `npm test --prefix frontend` | UI suite only |
| `docker compose up --build` | Full stack: Postgres + API + nginx web |

## Environment

`backend/.env`

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `NODE_ENV` | `development` | `production` hides `devResetToken` |
| `DATABASE_URL` | `file:./dev.db?connection_limit=1` | SQLite path, resolved under `backend/prisma` |
| `JWT_SECRET` | dev value | Change in production |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `QR_SECRET` | dev value | HMAC key for QR signatures |
| `FRONTEND_URL` | `http://localhost:5173` | Used in emailed links |
| `BACKEND_URL` | `http://localhost:4000` | Used for absolute upload URLs |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | empty | If empty, mail is written to `backend/outbox/*.html` |

`frontend/.env`

| Variable | Default |
| --- | --- |
| `VITE_API_URL` | `http://localhost:4000/api` |

### Run the full stack with Docker

The included `docker-compose.yml` builds the API and web images, runs PostgreSQL 16, and
serves the production React build through nginx:

```bash
docker compose up --build
docker compose exec backend npm run db:seed   # demo data, once
```

- Web: <http://localhost:5173>
- API: <http://localhost:4000/api> · health: <http://localhost:4000/health>
- Adminer (optional): `docker compose --profile tools up -d adminer` → <http://localhost:8080>

The backend image patches the Prisma provider to `postgresql` at build time and runs
`prisma db push` on start, so no manual migration step is needed. Uploads and the dev
outbox live in named volumes. Set `JWT_SECRET` and `QR_SECRET` in the environment (or a
root `.env` file) before using this beyond a demo.

The default local workflow above (`npm run dev`, SQLite) does not need Docker.

### PostgreSQL without Docker

The schema avoids Prisma enums so it can move to Postgres. To do so:

1. Set `provider = "postgresql"` in `backend/prisma/schema.prisma`.
2. Set `DATABASE_URL="postgresql://ems:ems@localhost:5432/ems?schema=public"`.
3. Start just the database: `docker compose up -d db` (or use your own server).
4. Create a fresh migration: `npx prisma migrate dev --name init` (inside `backend`).
5. Seed: `npm run db:seed --prefix backend`.

## Seed accounts

All passwords are case-sensitive.

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Admin | `admin@ems.com` | `Admin@123` | Approvals, users, moderation |
| Organizer | `organizer@ems.com` | `Pass@1234` | Approved; owns several events |
| Organizer | `pending@ems.com` | `Pass@1234` | Not approved; event waits for admin |
| Staff | `staff1@ems.com` | `Staff@1234` | Assigned to several gates |
| Staff | `staff2@ems.com` | `Staff@1234` | Assigned to different gates |
| Attendee | `attendee1@ems.com` … `attendee5@ems.com` | `Pass@1234` | Confirmed tickets, a live hold, a refund |

The seed includes 9 events, confirmed bookings and payments, issued tickets, some
check-ins, one live pending hold, one cancelled/refunded booking, notifications, and local
SVG poster covers in `backend/uploads`.

### Test cards

| Number | Result |
| --- | --- |
| `4242 4242 4242 4242` | Success |
| `4000 0000 0000 0002` | Declined — the hold survives, retry with `4242…` |

Any future expiry (`12/40`) and any 3–4 digit CVC are accepted. Only the last four digits
are stored.

## Business rules

- **Holds.** A paid order holds stock for 10 minutes. A conditional SQL update
  (`quantity - sold - held >= requested`) inside a transaction makes overbooking
  impossible, including under parallel requests. Free orders confirm immediately.
- **Stock.** `sold` and `held` live on the ticket type. Confirming moves `held → sold`;
  cancelling or expiring moves stock back. Ticket-type quantity cannot drop below
  `sold + held`.
- **Payments.** One payment row per booking. A decline stores `FAILED`; a retry upserts the
  same row to `SUCCESS`. The booking stays `PENDING` until payment succeeds.
- **QR.** The payload is `base64url(ticketId.randomHex).HMAC-SHA256(payload, QR_SECRET)`.
  A tampered signature returns `INVALID`. The raw token is what the scanner sends.
- **Check-in.** One attendance row per ticket (`ticketId` unique). Concurrent scans of the
  same QR produce exactly one `GRANTED`; the rest get `ALREADY_USED`. A valid ticket at the
  wrong event returns `WRONG_EVENT`. Only the organizer, assigned staff, or an admin may
  scan, and only while the event is `PUBLISHED`.
- **Refunds.** A confirmed booking can be cancelled until `refundDeadlineHours` before the
  event. Cancelling releases stock, cancels every ticket, and marks the payment
  `REFUNDED`. After the deadline the API returns `REFUND_WINDOW_CLOSED`.
- **Approval.** Publishing as an unapproved organizer produces `PENDING_APPROVAL`; an
  admin approves it to `PUBLISHED`. Admin unpublish returns it to `DRAFT`.
- **RBAC.** Roles are enforced in the API on every protected route, not just hidden in the
  UI. Admins cannot change their own role or deactivate themselves.
- **Email.** Confirmation, ticket and refund mail goes through SMTP when configured;
  otherwise it is written to `backend/outbox` and logged, so the flow works offline.

## Requirements and test cases

- [Requirements specification](docs/requirements.md) — actors, functional and non-functional
  requirements, business rules, user stories and a traceability matrix.
- [Test cases](docs/test-cases.md) — TC-1…TC-7 manual acceptance scripts and the mapping to
  the automated suites.
- [UML documentation](docs/uml/README.md) — use cases, class, object, activity, sequence,
  state, component, deployment and ER diagrams, plus the rendered PNG/PDF package.

## API

Full reference: [`backend/docs/API.md`](backend/docs/API.md).

Base URL `http://localhost:4000/api`. Authentication is `Authorization: Bearer <token>`.

```mermaid
flowchart LR
  A["/auth"] --> A1["register · login · me · reset"]
  E["/events"] --> E1["public list/detail"]
  E --> E2["organizer CRUD · tickets · staff · dashboard"]
  B["/bookings"] --> B1["hold · mine · detail · cancel"]
  P["/payments"] --> P1["checkout"]
  T["/tickets"] --> T1["mine · detail · PDF · ICS"]
  C["/checkin"] --> C1["scan · manual"]
  N["/notifications"] --> N1["list · read"]
  AD["/admin"] --> AD1["stats · users · approvals"]
```

## Tests

```bash
npm run test:all
```

- **API — 46 tests** (`backend/tests/api.test.ts`), run against a disposable SQLite
  database that is reset before the suite. Covers auth, validation, RBAC, event lifecycle,
  publishing and approval, search, holds, per-order limits, sale windows, free orders,
  declined-card retry, QR data/PDF/ICS, QR tampering, wrong-event scans, ten parallel scans
  for one ticket, manual code and email check-in, staff permissions, poster upload
  restrictions, refunds and deadlines, dashboards, CSV export, admin stats, self-change
  protection, deactivation, notifications, and **20 buyers racing for the last 5 tickets**
  (exactly 5 succeed, 15 get `SOLD_OUT`, and `sold + held` never exceeds stock).
- **UI — 14 tests** (`frontend/src/**/*.test.ts(x)`): button states, status-chip mapping,
  ticket primitive, empty/error states, countdown formatting, map links.

Manual acceptance scripts TC-1…TC-7 live in [docs/test-cases.md](docs/test-cases.md).
`npm run check:i18n` verifies that all 500+ UI keys exist in both English and Arabic.

## Project layout

```
EMD/
├─ backend/
│  ├─ prisma/            schema, migration, seed
│  ├─ src/
│  │  ├─ controllers/    HTTP parsing and response shapes
│  │  ├─ services/       booking, payment, ticket, check-in, dashboard, admin
│  │  ├─ routes/         route table + RBAC
│  │  ├─ middleware/     auth, upload, errors
│  │  ├─ lib/            prisma, security, mailer, PDF, ICS, transactions
│  │  └─ validation/     Zod schemas
│  ├─ tests/             Vitest + Supertest
│  ├─ docs/API.md
│  ├─ uploads/           seeded poster SVGs
│  ├─ outbox/            dev email output
│  └─ Dockerfile
├─ frontend/
│  ├─ src/
│  │  ├─ pages/          public, auth, organizer, admin, scanner
│  │  ├─ components/     layout, event cards, UI primitives
│  │  ├─ context/        auth, theme
│  │  ├─ hooks/          countdown
│  │  ├─ lib/            API client, types, formatters, i18n
│  │  ├─ locales/        en.json, ar.json
│  │  └─ test/           setup
│  ├─ Dockerfile
│  └─ nginx.conf
├─ docs/
│  ├─ design-plan.md
│  ├─ requirements.md    SRS, actors, FR/NFR, user stories
│  ├─ test-cases.md      TC-1..TC-7 + automated coverage map
│  ├─ uml/               architecture, ERD, use cases, class, object,
│  │                     activity, sequences, states, component, deployment
│  └─ screenshots/
├─ scripts/check-i18n.cjs
└─ docker-compose.yml    Postgres + API + web (Adminer under the tools profile)
```

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    R["React 18 + Vite"]
    Q["TanStack Query"]
    CAM["Camera / manual input"]
  end
  subgraph API["Express + TypeScript"]
    M["helmet · cors · rate limit"]
    AU["JWT + RBAC"]
    S["Services"]
    CR["node-cron expiry"]
  end
  subgraph Data
    P["Prisma"]
    DB[("SQLite / PostgreSQL")]
    F["uploads · outbox"]
  end
  R --> Q -->|"/api"| M --> AU --> S --> P --> DB
  S --> F
  CR --> S
  CAM --> Q
```

Deeper diagrams: [architecture](docs/uml/architecture.md),
[use cases](docs/uml/use-cases.md), [class](docs/uml/class.md),
[activity](docs/uml/activity.md), [component](docs/uml/component.md),
[deployment](docs/uml/deployment.md), [sequences](docs/uml/sequences.md),
[states](docs/uml/states.md), and the [rendered diagram package](docs/uml/diagrams/README.md)
(PNG + combined PDF).

## Data model

```mermaid
erDiagram
  USER ||--o{ EVENT : organizes
  USER ||--o{ BOOKING : places
  USER ||--o{ EVENT_STAFF : works
  USER ||--o{ ATTENDANCE : scans
  EVENT ||--o{ TICKET_TYPE : offers
  EVENT ||--o{ BOOKING : receives
  TICKET_TYPE ||--o{ BOOKING_ITEM : ordered
  TICKET_TYPE ||--o{ TICKET : issued
  BOOKING ||--|{ BOOKING_ITEM : contains
  BOOKING ||--o{ TICKET : issues
  BOOKING ||--o| PAYMENT : paid_by
  TICKET ||--o| ATTENDANCE : scanned_at

  EVENT {
    string id PK
    string organizerId FK
    string title
    string status
    datetime startAt
    int capacity
  }
  TICKET_TYPE {
    string id PK
    string eventId FK
    float price
    int quantity
    int sold
    int held
  }
  BOOKING {
    string id PK
    string userId FK
    string eventId FK
    string status
    datetime expiresAt
  }
  TICKET {
    string id PK
    string bookingId FK
    string ticketCode UK
    string qrToken UK
    string status
  }
  PAYMENT {
    string id PK
    string bookingId FK
    string status
    string last4
  }
  ATTENDANCE {
    string id PK
    string ticketId FK
    datetime checkInTime
  }
```

Full ERD: [docs/uml/erd.md](docs/uml/erd.md).

## Design system

The palette is defined once as CSS variables in `frontend/src/index.css` and exposed to
Tailwind as `rgb(var(--token-rgb) / <alpha-value>)`, so opacity modifiers work.

| Token | Light | Role |
| --- | --- | --- |
| Ink | `#15173B` | Text, dark bands, logo |
| Ultramarine | `#3B3BF5` | Primary action, links |
| Paper | `#F7F4EC` | Page background |
| Stub | `#FFFFFF` | Cards and ticket stubs |
| Mist | `#E4E1D8` | Borders and dividers |
| Marigold | `#F2B33D` | Accent, next-up, warnings |
| Granted | `#12A66A` | Success / admitted |
| Invalid | `#D93A3F` | Errors / cancelled |

Type: Bricolage Grotesque for display, Plus Jakarta Sans for UI, IBM Plex Sans Arabic for
Arabic. The ticket primitive (`TicketShape`) is the one place that draws perforations and
notches; it supports horizontal and vertical stubs and is reused on the home hero,
checkout summary, ticket detail and confirmation. The scanner is intentionally always
dark, like a gate device.

See [`docs/design-plan.md`](docs/design-plan.md) for the wireframes and review notes.

## Assumptions

- **Payments are simulated.** No real gateway or card data storage; only the last four
  digits are kept. The decline card is a fixed test value.
- **Email is optional.** Without SMTP, messages are written to `backend/outbox` and logged
  so the flow is fully testable offline.
- **Seeded posters are generated SVGs.** They stand in for real event photography and keep the
  repo self-contained. Organizer uploads accept JPEG, PNG and WebP only (no SVG), so an
  uploaded file can never carry script into the browser.
- **One currency.** All money is EGP, stored as a float for demo simplicity.
- **SQLite is the default** to make the project runnable with one command; the schema and
  queries are kept PostgreSQL-compatible, but a fresh migration is required after changing
  the provider.
- **Event completion is automatic.** A daily cron job marks `PUBLISHED` events whose `endAt`
  has passed as `COMPLETED`, so reporting stays accurate without manual intervention.
- **The scanner uses the browser camera** via `html5-qrcode`. On a machine without a
  camera, manual ticket-code and email lookup remain fully functional.
- **JWT is stateless.** Deactivating an account blocks new logins immediately; an already
  issued token remains valid until it expires (7 days).
- **The seed is demo data.** It is safe to reset with `npm run db:reset`; doing so changes
  record IDs.
