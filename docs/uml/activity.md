# Activity diagrams

Three activities carry most of the product: creating an event (with admin approval),
booking and paying for tickets (which issues the QR tickets), and scanning at the gate.
Each lane is a subgraph so the swimlane ownership is explicit.

## 1. Event creation and approval

```mermaid
flowchart TD
  subgraph Organizer["Organizer"]
    A([Start]) --> B[Open create-event wizard]
    B --> C[Enter title, category, venue, times and capacity]
    C --> D[Add ticket types with price, quantity and sale window]
    D --> E[Upload a poster image]
    E --> F[Assign gate staff by email]
    F --> G[Review and press Publish]
  end

  subgraph API["API · EventService"]
    G --> H{Validation passes?}
    H -->|no| H1[Return VALIDATION_ERROR / CAPACITY_EXCEEDED]
    H1 --> C
    H -->|yes| I{At least one ticket type?}
    I -->|no| I1[Return NO_TICKET_TYPES]
    I1 --> D
    I -->|yes| J{Organizer approved?}
    J -->|yes| K[status = PUBLISHED]
    J -->|no| L[status = PENDING_APPROVAL]
  end

  subgraph Admin["Admin"]
    L --> M[Open the approvals queue]
    M --> N{Approve?}
    N -->|approve| O[POST /admin/events/:id/approve → PUBLISHED]
    N -->|reject| P[POST /admin/events/:id/unpublish → DRAFT]
  end

  K --> Q([Visible in public search and on sale])
  O --> Q
  P --> R([Back in the organizer's drafts])

  subgraph DB["Persistence"]
    K -.-> S[(Event + TicketType + EventStaff rows)]
    O -.-> S
    P -.-> S
  end
```

## 2. Booking, payment and QR issuing

```mermaid
flowchart TD
  subgraph Attendee["Attendee"]
    A([Start]) --> B[Open an event and choose quantities]
    B --> C[Press Book tickets]
    C --> D[Hold screen with 10:00 countdown]
    D --> E[Enter card details]
    E --> F{Payment result}
    F -->|declined| G[Show decline, keep the hold]
    G --> E
    F -->|success| H([Tickets with QR, PDF and calendar file])
  end

  subgraph API["API · BookingService / PaymentService"]
    C --> I{Bid available?}
    I -->|no| J[SOLD_OUT]
    J --> B
    I -->|yes| K[Conditional UPDATE held = held + qty]
    K --> L[Create Booking PENDING and items]
    L --> M{Total = 0?}
    M -->|yes| N[Confirm immediately and issue tickets]
    M -->|no| O[Return booking and expiresAt]
    F --> P{Card ends 0002?}
    P -->|yes| Q[Upsert Payment FAILED]
    P -->|no| R[Release held, increment sold, CONFIRMED, issue tickets]
  end

  subgraph DB["Persistence"]
    K -.-> S[(TicketType)]
    L -.-> T[(Booking + BookingItem)]
    N -.-> U[(Ticket rows with signed qrToken)]
    R -.-> U
    R -.-> V[(Payment SUCCESS)]
    Q -.-> W[(Payment FAILED)]
  end

  subgraph Jobs["Background"]
    X[node-cron every minute] --> Y{expiresAt < now?}
    Y -->|yes| Z[status = EXPIRED, held -= qty]
  end

  O -.-> D
  D -.-> X
  N --> H
  R --> H
```

Free orders take the `Total = 0` branch and never touch the card form. A declined card keeps
the hold alive so the attendee can retry before the ten minutes run out.

## 3. Attendance check-in

```mermaid
flowchart TD
  subgraph Staff["Gate staff"]
    A([Start]) --> B[Choose the event in the scanner]
    B --> C{Input method}
    C -->|camera| D[Scan the QR code]
    C -->|manual| E[Type ticket code or email]
    D --> F[Full-screen result]
    E --> F
  end

  subgraph API["API · CheckinService"]
    D --> G{Assigned to this event?}
    E --> G
    G -->|no| H[403 FORBIDDEN]
    G -->|yes| I{Event PUBLISHED?}
    I -->|no| J[EVENT_NOT_ACTIVE]
    I -->|yes| K{Signature valid?}
    K -->|no| L[INVALID]
    K -->|yes| M{Ticket exists?}
    M -->|no| L
    M -->|yes| N{Same event?}
    N -->|no| O[WRONG_EVENT]
    N -->|yes| P{Booking or ticket cancelled?}
    P -->|yes| Q[CANCELLED]
    P -->|no| R{Attendance already exists?}
    R -->|yes| S[ALREADY_USED with previous time]
    R -->|no| T[Conditional UPDATE status = USED]
    T --> U{One row updated?}
    U -->|no| S
    U -->|yes| V[INSERT Attendance unique ticketId]
    V --> W[GRANTED with holder and ticket type]
  end

  subgraph DB["Persistence"]
    T -.-> X[(Ticket)]
    V -.-> Y[(Attendance)]
  end

  F --> F1{Result}
  F1 -->|green| Z([Admit])
  F1 -->|amber or red| Z1([Refuse and explain])
  W --> F1
  L --> F1
  O --> F1
  Q --> F1
  S --> F1
  J --> F1
```

The unique `Attendance.ticketId` is the race guard: two simultaneous scans both try the
conditional update, exactly one changes a row, and the loser receives `ALREADY_USED`.
