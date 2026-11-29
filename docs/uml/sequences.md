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
  API->>DB: Load booking; check PENDING and not expired
  alt card ends 0002
    API->>DB: UPSERT Payment (FAILED)
    API-->>UI: 402 CARD_DECLINED
    Note over UI,A: Hold stays alive; retry is allowed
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
