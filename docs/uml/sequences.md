# Sequence diagrams

## 1. Hold tickets, pay, and issue tickets

```mermaid
sequenceDiagram
  autonumber
  actor A as Attendee
  participant UI as React app
  participant API as Express API
  participant DB as SQLite / Prisma
  participant M as Mailer

  A->>UI: Choose quantity and press "Hold tickets"
  UI->>API: POST /bookings { eventId, items }
  API->>DB: BEGIN
  loop each ticket type
    API->>DB: UPDATE TicketType<br/>SET held = held + qty<br/>WHERE quantity - sold - held >= qty
    alt no row updated
      API->>DB: ROLLBACK
      API-->>UI: 409 SOLD_OUT
    else row updated
      API->>DB: INSERT Booking (PENDING, expiresAt = now + 10 min)<br/>INSERT BookingItem
    end
  end
  API->>DB: COMMIT
  API-->>UI: 201 { booking }
  UI-->>A: Checkout with 10:00 countdown

  A->>UI: Enter card and pay
  UI->>API: POST /payments/checkout
  API->>DB: Load booking and check that it is PENDING and not expired
  alt card ends 0002
    API->>DB: UPSERT Payment (FAILED)
    API-->>UI: 402 CARD_DECLINED
    Note over UI,A: Hold stays alive, retry is allowed
  else card succeeds
    API->>DB: BEGIN
    API->>DB: UPDATE TicketType SET held = held - qty, sold = sold + qty
    API->>DB: UPDATE Booking SET status = CONFIRMED
    API->>DB: UPSERT Payment (SUCCESS, last4)
    API->>DB: INSERT Ticket rows with signed qrToken
    API->>DB: COMMIT
    API->>M: Send confirmation + tickets
    API-->>UI: 200 { status: SUCCESS, booking }
    UI-->>A: Tear-open confirmation + QR
  end
```

Free orders skip the payment step: the hold transaction confirms immediately and issues
tickets.

## 2. Gate scan

```mermaid
sequenceDiagram
  autonumber
  actor S as Gate staff
  participant SC as Scanner page
  participant API as Express API
  participant DB as SQLite / Prisma

  S->>SC: Point camera at QR (or type a code)
  SC->>API: POST /checkin { qrToken, eventId }
  API->>API: Verify HMAC signature and decode ticket id
  alt signature invalid
    API-->>SC: 200 { code: INVALID }
  else valid
    API->>DB: Load ticket, booking, event, attendance
    alt wrong event
      API-->>SC: 200 { code: WRONG_EVENT }
    else cancelled ticket or booking
      API-->>SC: 200 { code: CANCELLED }
    else event not published
      API-->>SC: 200 { code: EVENT_NOT_ACTIVE }
    else already has attendance
      API-->>SC: 200 { code: ALREADY_USED }
    else first scan
      API->>DB: INSERT Attendance (unique ticketId)
      API->>DB: UPDATE Ticket SET status = USED
      API-->>SC: 200 { code: GRANTED, holder, type }
    end
  end
  SC-->>S: Full-screen green / amber / red result
```

Two simultaneous scans race on the unique `Attendance.ticketId`. The winner gets
`GRANTED`; every loser gets `ALREADY_USED`. The test suite asserts exactly one grant out
of ten parallel requests.

## 3. Cancel and refund

```mermaid
sequenceDiagram
  autonumber
  actor A as Attendee
  participant API as Express API
  participant DB as SQLite / Prisma
  participant M as Mailer

  A->>API: POST /bookings/:id/cancel
  API->>DB: Load booking + event + payment
  alt booking PENDING
    API->>DB: BEGIN<br/>held -= qty<br/>status = CANCELLED<br/>COMMIT
    API-->>A: { cancelled: true }
  else booking CONFIRMED and inside refund window
    API->>DB: BEGIN<br/>sold -= qty<br/>tickets = CANCELLED<br/>payment = REFUNDED<br/>booking = CANCELLED<br/>COMMIT
    API->>M: Refund confirmation
    API-->>A: { cancelled: true, refunded: true }
  else past refund deadline
    API-->>A: 400 REFUND_WINDOW_CLOSED
  end
```

## 4. Expiry job

```mermaid
sequenceDiagram
  autonumber
  participant C as node-cron (every minute)
  participant API as Booking service
  participant DB as SQLite / Prisma

  C->>API: expireHolds()
  API->>DB: Find PENDING bookings with expiresAt < now
  loop each booking
    API->>DB: BEGIN<br/>release held stock<br/>status = EXPIRED<br/>COMMIT
  end
  API-->>C: count expired
```

The same release path is used by cancellation, so stock cannot leak when a hold times out.

## 5. Create an event (with admin approval)

```mermaid
sequenceDiagram
  autonumber
  actor O as Organizer
  participant W as Event wizard
  participant API as Express API
  participant DB as SQLite / Prisma
  actor A as Admin

  O->>W: Basic info, capacity, poster, ticket types, staff
  W->>API: POST /events { title, category, startAt, endAt, capacity }
  API->>DB: INSERT Event (DRAFT, organizerId)
  API-->>W: 201 { event }
  W->>API: POST /events/:id/ticket-types (per type)
  API->>DB: INSERT TicketType
  W->>API: POST /events/:id/image (multipart)
  API->>API: multer: JPG / PNG / WebP, max 5 MB
  API->>DB: UPDATE Event.imageUrl
  W->>API: POST /events/:id/staff { email }
  API->>DB: INSERT EventStaff
  W->>API: POST /events/:id/publish
  alt organizer approved
    API->>DB: UPDATE Event SET status = PUBLISHED
    API-->>W: 200 { event: PUBLISHED }
  else organizer not approved
    API->>DB: UPDATE Event SET status = PENDING_APPROVAL
    API-->>W: 200 { event: PENDING_APPROVAL }
  end

  A->>API: GET /admin/events?status=PENDING_APPROVAL
  API-->>A: pending events
  A->>API: POST /admin/events/:id/approve
  API->>DB: UPDATE Event SET status = PUBLISHED
  API-->>A: 200 { event: PUBLISHED }
  Note over O,A: The event is now public, accepts holds and gate scans
```

Validation failures (`VALIDATION_ERROR`, `CAPACITY_EXCEEDED`, `START_IN_PAST`,
`NO_TICKET_TYPES`) reject the step and leave the event in `DRAFT`.

## 6. Organizer dashboard load

```mermaid
sequenceDiagram
  autonumber
  actor O as Organizer
  participant D as Dashboard page
  participant API as Express API
  participant DB as SQLite / Prisma

  O->>D: Open /organizer/events/:id/dashboard
  loop every 10 seconds (TanStack Query refetchInterval)
    D->>API: GET /events/:id/dashboard
    API->>API: Require ORGANIZER / ADMIN and ownership
    par Totals and stock
      API->>DB: Aggregate Booking, BookingItem, Ticket, Attendance
    and Sales timeline
      API->>DB: Group confirmed bookings by day
    and Ticket-type split
      API->>DB: Group TicketType sold and revenue
    and Gate activity
      API->>DB: Group Attendance by hour
    end
    API-->>D: { totals, salesByDay, byTicketType, checkInsByHour, recentBookings, latestCheckIns }
    D-->>O: KPIs, revenue chart, type bars, admit marks, recent activity
  end
```

`GET /events/:id/attendees` and `GET /events/:id/attendees/export.csv` share the same
ownership check and power the attendee table and CSV download.
