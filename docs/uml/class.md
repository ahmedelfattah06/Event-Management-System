# Class diagram

The domain classes are the Prisma models in `backend/prisma/schema.prisma`; role and status
values are strings so the same schema runs on SQLite and PostgreSQL. The service classes are
shown alongside them because every business rule lives in `backend/src/services`, not in the
data classes. `User` is one class with a `role` discriminator — the application does not
subclass attendees, organizers, staff and admins.

```mermaid
classDiagram
  direction LR

  class User {
    +String id
    +String name
    +String email
    +String passwordHash
    +String phone
    +String role
    +Boolean isActive
    +Boolean isApproved
    +String organizationName
    +String resetToken
    +DateTime resetTokenExpiresAt
    +DateTime createdAt
    +DateTime updatedAt
    +register()
    +login()
    +updateProfile()
    +forgotPassword()
    +resetPassword()
  }

  class Event {
    +String id
    +String organizerId
    +String title
    +String description
    +String category
    +String location
    +DateTime startAt
    +DateTime endAt
    +Int capacity
    +String imageUrl
    +String status
    +Boolean refundable
    +Int refundDeadlineHours
    +DateTime createdAt
    +DateTime updatedAt
    +publish()
    +cancel()
    +availableSeats()
  }

  class TicketType {
    +String id
    +String eventId
    +String name
    +Float price
    +Int quantity
    +Int sold
    +Int held
    +DateTime saleStart
    +DateTime saleEnd
    +Int maxPerOrder
    +available()
    +isOnSale(now)
  }

  class Booking {
    +String id
    +String userId
    +String eventId
    +Float totalAmount
    +String status
    +DateTime expiresAt
    +DateTime createdAt
    +confirm()
    +cancel()
    +total()
  }

  class BookingItem {
    +String id
    +String bookingId
    +String ticketTypeId
    +Int quantity
    +Float unitPrice
    +subtotal()
  }

  class Ticket {
    +String id
    +String bookingId
    +String ticketTypeId
    +String ticketCode
    +String qrToken
    +String status
    +String holderName
    +DateTime issuedAt
    +qrPayload()
    +validate()
  }

  class Payment {
    +String id
    +String bookingId
    +Float amount
    +String method
    +String last4
    +String status
    +String transactionRef
    +DateTime paidAt
    +refund()
  }

  class Attendance {
    +String id
    +String ticketId
    +String staffId
    +DateTime checkInTime
    +String method
  }

  class EventStaff {
    +String eventId
    +String userId
  }

  class Notification {
    +String id
    +String userId
    +String type
    +String message
    +String link
    +Boolean isRead
    +DateTime sentAt
    +markRead()
  }

  class AuthService {
    +register(input)
    +login(input)
    +updateProfile(userId, input)
    +forgotPassword(email)
    +resetPassword(token, password)
  }

  class EventService {
    +listPublicEvents(query)
    +getPublicEvent(id)
    +createEvent(user, input)
    +updateEvent(id, user, input)
    +publishEvent(id, user)
    +cancelEvent(id, user)
    +addTicketType(id, user, input)
    +assignStaff(id, user, email)
  }

  class BookingService {
    +createBooking(user, input)
    +getBooking(id, user)
    +cancelBooking(id, user)
    +expireBooking(id)
    +expireOverdueBookings()
    +runTx(fn)
  }

  class PaymentService {
    +checkout(user, input)
  }

  class TicketService {
    +listMyTickets(userId)
    +getTicket(id, user)
    +ticketPdf(id, user)
    +ticketIcs(id, user)
  }

  class CheckinService {
    +checkin(user, input)
    +manualCheckin(user, input)
  }

  class DashboardService {
    +eventDashboard(id, user)
    +attendees(id, user, query)
    +exportCsv(id, user)
  }

  class AdminService {
    +stats()
    +listUsers(query)
    +updateUser(id, admin, input)
    +approveEvent(id)
  }

  User "1" --> "0..*" Event : organizes
  User "1" --> "0..*" Booking : places
  User "1" --> "0..*" EventStaff : staffs
  User "1" --> "0..*" Attendance : scans
  User "1" --> "0..*" Notification : receives
  Event "1" --> "1..*" TicketType : offers
  Event "1" --> "0..*" Booking : receives
  Event "1" --> "0..*" EventStaff : assigns
  TicketType "1" --> "0..*" BookingItem : ordered as
  TicketType "1" --> "0..*" Ticket : issued as
  Booking "1" --> "1..*" BookingItem : contains
  Booking "1" --> "0..*" Ticket : issues
  Booking "1" --> "0..1" Payment : paid by
  Ticket "1" --> "0..1" Attendance : scanned at

  EventService ..> Event
  EventService ..> TicketType
  BookingService ..> Booking
  BookingService ..> TicketType
  PaymentService ..> Payment
  PaymentService ..> Booking
  TicketService ..> Ticket
  CheckinService ..> Attendance
  CheckinService ..> Ticket
  DashboardService ..> Booking
  AdminService ..> User

  note for User "role: ATTENDEE | ORGANIZER | STAFF | ADMIN"
  note for Event "status: DRAFT | PENDING_APPROVAL | PUBLISHED | CANCELLED | COMPLETED"
  note for Booking "status: PENDING | CONFIRMED | CANCELLED | EXPIRED"
  note for Ticket "status: VALID | USED | CANCELLED"
  note for Payment "status: SUCCESS | FAILED | REFUNDED"
  note for Attendance "one row per ticket; ticketId is unique"
```

## Multiplicities and constraints

- `Event → TicketType` is one-to-many with at least one type before publishing; deleting an
  event cascades its types, bookings and tickets.
- `Booking → BookingItem` is a composition: items exist only as part of a booking.
- `Payment` and `Attendance` are optional one-to-one rows (`bookingId` and `ticketId` are
  unique), which is what makes payment retries and duplicate scans idempotent.
- `EventStaff` has a composite primary key `(eventId, userId)`.
- `TicketType.sold + held <= quantity` is an invariant enforced by a conditional SQL update
  inside `BookingService.runTx`, not by the class diagram itself.
