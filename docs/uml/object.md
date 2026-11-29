# Object diagram

A snapshot of one real scenario after a successful payment: Amira Hassan books two VIP
terrace tickets for the Cairo Jazz Festival, pays with the test card, and one of the two
tickets is scanned at the gate. The values are illustrative but follow the shapes and rules
of the running system (one payment per booking, one attendance per ticket, stock moved from
`held` to `sold`).

```mermaid
classDiagram
  direction LR

  class user_amira["amira : User"] {
    <<instance>>
    id = "usr_amira01"
    name = "Amira Hassan"
    email = "attendee1@ems.com"
    role = "ATTENDEE"
    isActive = true
    isApproved = true
  }

  class event_jazz["jazz : Event"] {
    <<instance>>
    id = "evt_jazz01"
    title = "Cairo Jazz Festival · مهرجان القاهرة للجاز"
    location = "Cairo Opera House, Cairo"
    status = "PUBLISHED"
    capacity = 650
    refundable = true
    refundDeadlineHours = 24
  }

  class type_vip["vip : TicketType"] {
    <<instance>>
    id = "tt_vip01"
    name = "VIP terrace · شرفة كبار الزوار"
    price = 1200.00
    quantity = 150
    sold = 87
    held = 2
    maxPerOrder = 6
  }

  class booking_1["booking : Booking"] {
    <<instance>>
    id = "bkg_9f2c41"
    totalAmount = 2400.00
    status = "CONFIRMED"
    expiresAt = "2026-11-29T19:12:00Z"
  }

  class item_1["item : BookingItem"] {
    <<instance>>
    id = "bi_1"
    quantity = 2
    unitPrice = 1200.00
  }

  class ticket_a["ticketA : Ticket"] {
    <<instance>>
    id = "tkt_a"
    ticketCode = "EMS-evt_jazz01-A7K2Q9"
    status = "USED"
    holderName = "Amira Hassan"
  }

  class ticket_b["ticketB : Ticket"] {
    <<instance>>
    id = "tkt_b"
    ticketCode = "EMS-evt_jazz01-M4P8R2"
    status = "VALID"
    holderName = "Amira Hassan"
  }

  class payment_1["payment : Payment"] {
    <<instance>>
    id = "pay_1"
    amount = 2400.00
    method = "CARD"
    last4 = "4242"
    status = "SUCCESS"
    transactionRef = "TXN-9K2L-3F7Q1MZA"
  }

  class attendance_1["scan : Attendance"] {
    <<instance>>
    id = "att_1"
    method = "QR"
    checkInTime = "2026-12-12T19:41:08Z"
  }

  class staff_hassan["hassan : User"] {
    <<instance>>
    name = "Hassan Ali"
    role = "STAFF"
  }

  user_amira --> booking_1 : places
  booking_1 --> event_jazz : for
  booking_1 --> item_1 : contains
  item_1 --> type_vip : of type
  booking_1 --> ticket_a : issues
  booking_1 --> ticket_b : issues
  ticket_a --> type_vip : of type
  ticket_b --> type_vip : of type
  booking_1 --> payment_1 : paid by
  ticket_a --> attendance_1 : scanned at
  staff_hassan --> attendance_1 : records
  event_jazz --> type_vip : offers
```

## What the snapshot shows

- One `Booking` owns one `BookingItem` and two `Ticket` rows; the booking total is the item
  subtotal (`2 × 1200`), not a sum over tickets.
- `Payment.bookingId` is unique, so a declined retry updates `payment_1` instead of creating a
  second payment.
- Only `ticketA` has an `Attendance`; `ticketB` is still `VALID`. A second scan of `ticketA`
  would return `ALREADY_USED`, and scanning `ticketB` would create `att_2` and flip it to
  `USED`.
