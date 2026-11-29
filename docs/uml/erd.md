# Entity–relationship diagram

Enums are stored as strings so the same schema runs on SQLite and PostgreSQL.

```mermaid
erDiagram
  USER ||--o{ EVENT : organizes
  USER ||--o{ BOOKING : places
  USER ||--o{ EVENT_STAFF : works
  USER ||--o{ ATTENDANCE : scans
  USER ||--o{ NOTIFICATION : receives
  EVENT ||--o{ TICKET_TYPE : offers
  EVENT ||--o{ BOOKING : receives
  EVENT ||--o{ EVENT_STAFF : assigns
  TICKET_TYPE ||--o{ BOOKING_ITEM : "ordered as"
  TICKET_TYPE ||--o{ TICKET : "issued as"
  BOOKING ||--|{ BOOKING_ITEM : contains
  BOOKING ||--o{ TICKET : issues
  BOOKING ||--o| PAYMENT : paid_by
  TICKET ||--o| ATTENDANCE : scanned_at

  USER {
    string id PK
    string name
    string email UK
    string passwordHash
    string phone
    string role "ATTENDEE | ORGANIZER | STAFF | ADMIN"
    boolean isActive
    boolean isApproved
    string organizationName
    string resetToken
    datetime resetTokenExpiresAt
    datetime createdAt
  }

  EVENT {
    string id PK
    string organizerId FK
    string title
    string description
    string category
    string location
    datetime startAt
    datetime endAt
    int capacity
    string imageUrl
    string status "DRAFT | PENDING_APPROVAL | PUBLISHED | CANCELLED | COMPLETED"
    boolean refundable
    int refundDeadlineHours
  }

  TICKET_TYPE {
    string id PK
    string eventId FK
    string name
    float price
    int quantity
    int sold
    int held
    datetime saleStart
    datetime saleEnd
    int maxPerOrder
  }

  BOOKING {
    string id PK
    string userId FK
    string eventId FK
    float totalAmount
    string status "PENDING | CONFIRMED | CANCELLED | EXPIRED"
    datetime expiresAt
    datetime createdAt
  }

  BOOKING_ITEM {
    string id PK
    string bookingId FK
    string ticketTypeId FK
    int quantity
    float unitPrice
  }

  TICKET {
    string id PK
    string bookingId FK
    string ticketTypeId FK
    string ticketCode UK
    string qrToken UK
    string status "VALID | USED | CANCELLED"
    string holderName
    datetime issuedAt
  }

  PAYMENT {
    string id PK
    string bookingId FK "unique"
    float amount
    string method
    string last4
    string status "SUCCESS | FAILED | REFUNDED"
    string transactionRef UK
    datetime paidAt
  }

  ATTENDANCE {
    string id PK
    string ticketId FK "unique"
    string staffId FK
    datetime checkInTime
    string method "QR | MANUAL"
  }

  EVENT_STAFF {
    string eventId PK,FK
    string userId PK,FK
  }

  NOTIFICATION {
    string id PK
    string userId FK
    string type
    string message
    string link
    boolean isRead
    datetime sentAt
  }
```

## Invariants

- `TicketType.sold + TicketType.held <= TicketType.quantity` is enforced by a conditional
  SQL `UPDATE` inside a transaction, not by a read-then-write check.
- `Payment.bookingId` and `Attendance.ticketId` are unique: one payment per booking, one
  admission per ticket.
- `Event.capacity` is validated against the sum of ticket-type quantities on every create
  or update.
- Deleting a user cascades their events and bookings; deleting an event cascades its ticket
  types, bookings and tickets.
