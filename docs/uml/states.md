# State machines

## Event

```mermaid
stateDiagram-v2
  [*] --> DRAFT: organizer creates
  DRAFT --> PUBLISHED: publish (approved organizer)
  DRAFT --> PENDING_APPROVAL: publish (unapproved organizer)
  PENDING_APPROVAL --> PUBLISHED: admin approves
  PENDING_APPROVAL --> DRAFT: admin unpublishes
  PUBLISHED --> DRAFT: admin unpublishes
  PUBLISHED --> CANCELLED: organizer / admin cancels
  PUBLISHED --> COMPLETED: daily cron after endAt
  DRAFT --> [*]: delete
  CANCELLED --> [*]
  COMPLETED --> [*]
```

Only `PUBLISHED` events appear in public search, accept holds, and accept gate scans.
`COMPLETED` is produced by the daily cron job once `endAt` has passed.

## Booking

```mermaid
stateDiagram-v2
  [*] --> PENDING: stock held (paid ticket)
  [*] --> CONFIRMED: free order
  PENDING --> CONFIRMED: payment succeeds
  PENDING --> CANCELLED: attendee cancels hold
  PENDING --> EXPIRED: 10-minute hold elapses
  CONFIRMED --> CANCELLED: refund inside window
  CANCELLED --> [*]
  EXPIRED --> [*]
  CONFIRMED --> [*]: event attended
```

Every transition that leaves `PENDING` or `CONFIRMED` releases stock exactly once.

## Ticket

```mermaid
stateDiagram-v2
  [*] --> VALID: payment confirmed
  VALID --> USED: first successful scan
  VALID --> CANCELLED: booking refunded
  USED --> [*]
  CANCELLED --> [*]
```

`USED` is a one-way door. The gate result for a second scan is `ALREADY_USED`, never a
second admission.

## Payment

```mermaid
stateDiagram-v2
  [*] --> FAILED: declined card
  FAILED --> SUCCESS: retry with a good card
  [*] --> SUCCESS: first attempt succeeds
  SUCCESS --> REFUNDED: booking cancelled in window
  FAILED --> [*]
  REFUNDED --> [*]
```

A declined attempt upserts the single payment row for the booking, so retries do not
create duplicates.
