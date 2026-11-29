# Test cases and results

Manual acceptance cases TC-1…TC-7 (Jira task 153) plus the automated suites that cover the
same behaviour. Run the automated suites first; the manual cases are for the demo and the
final report.

## How to run

```bash
npm install --prefix backend && npm install --prefix frontend
npm run db:reset --prefix backend     # fresh SQLite + seed
npm run test:all                      # 46 API + 14 UI tests
npm run check:i18n
npm run dev                           # API :4000, web :5173
```

Seed accounts and test cards are listed in `README.md` (`admin@ems.com` / `Admin@123`,
`organizer@ems.com` / `Pass@1234`, `staff1@ems.com` / `Staff@1234`,
`attendee1@ems.com` / `Pass@1234`; cards `4242 4242 4242 4242` and
`4000 0000 0000 0002`).

## TC-1 — Accounts, sign-in and role boundaries

**Covers:** FR-1, BR-10, acceptance criteria 1 and 9.

**Preconditions:** seeded database; web and API running.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Register a new attendee with a valid email and `Pass@1234` | 201, signed in, welcome mail in `backend/outbox` |
| 2 | Register the same email again | `EMAIL_TAKEN`, form error in the current language |
| 3 | Register with `short`/`password` | Validation error: at least 8 characters with a letter and a number |
| 4 | Sign in as `attendee1@ems.com` and open `/organizer` | Redirect to `/forbidden`; the API returns 403 if called directly |
| 5 | Sign in as `staff1@ems.com` and open `/organizer/events` | Forbidden; staff can only open `/scanner` |
| 6 | As admin, try to change your own role or deactivate yourself | `SELF_CHANGE` error |
| 7 | Deactivate an attendee, then sign in as them | Login blocked with `UNAUTHORIZED` |
| 8 | Request a password reset, open the returned dev token link and set a new password | Reset succeeds; old password no longer works |

**Automated:** `authentication` (8 tests), `role-based access control` (4), admin parts of
`dashboards and exports` (self change + deactivation).

## TC-2 — Event creation, validation and approval

**Covers:** FR-2, BR-8, acceptance criteria 2 and 10.

**Preconditions:** signed in as `organizer@ems.com` (approved) and `pending@ems.com`
(unapproved); admin available.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Create an event with a past start time | `START_IN_PAST` |
| 2 | Set ticket quantities above capacity | `CAPACITY_EXCEEDED` |
| 3 | Create a valid draft with three ticket types | Event visible in the organizer table as `DRAFT`, absent from public search |
| 4 | Upload a 5 MB+ file or an SVG as the poster | Upload rejected; JPEG/PNG/WebP accepted |
| 5 | Assign `staff2@ems.com` as gate staff | Staff appears in the list and sees the event in the scanner after publish |
| 6 | Publish as the approved organizer | `PUBLISHED`; appears in public search |
| 7 | Publish as `pending@ems.com` | `PENDING_APPROVAL`, not public |
| 8 | Admin approves the pending event | `PUBLISHED`; notification sent to the organizer |
| 9 | Admin unpublishes a published event | `DRAFT`; disappears from public search |
| 10 | Try to delete a published event | `NOT_DRAFT`; cancel instead |

**Automated:** `event lifecycle` (9 tests, including the poster upload restriction), `public discovery` (2), `dashboards and exports`
(admin stats).

## TC-3 — Hold, stock and expiry

**Covers:** FR-3.1–FR-3.4, BR-1, BR-2, acceptance criteria 4 and 5.

**Preconditions:** a published event with at least 5 remaining tickets.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Book 2 tickets | Booking `PENDING`, `expiresAt` ≈ now + 10 min, availability drops by 2, checkout shows a live countdown |
| 2 | Request more than `maxPerOrder` | `MAX_PER_ORDER` |
| 3 | Request more than the remaining stock | `SOLD_OUT` (409) and stock unchanged |
| 4 | Cancel the pending hold | Booking `CANCELLED`, availability restored, no payment |
| 5 | Create another hold and wait 10 minutes, or run the expiry job | Booking `EXPIRED`, `held` released, checkout rejects with `BOOKING_EXPIRED` |
| 6 | Book a free ticket type | Booking confirms immediately, tickets issued, no card form |
| 7 | Run the race test (20 buyers, last 5 tickets) | Exactly 5 succeed; `sold + held` never exceeds 5 |

**Automated:** `booking holds and stock` (5), `overbooking under concurrency` (1).

## TC-4 — Simulated payment, decline and retry

**Covers:** FR-3.5–FR-3.7, BR-3, acceptance criteria 3 and 4.

**Preconditions:** a pending paid booking.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Pay with `4242 4242 4242 4242`, future expiry, 3-digit CVC | `SUCCESS`; booking `CONFIRMED`; tickets issued; confirmation mail with PDF in the outbox |
| 2 | Pay with a 15-digit number | `VALIDATION_ERROR` |
| 3 | Pay with `4000 0000 0000 0002` | 402 `CARD_DECLINED`; payment `FAILED`; booking stays `PENDING`; hold survives |
| 4 | Retry the same booking with `4242…` | Same payment row becomes `SUCCESS` (no duplicate); tickets issued |
| 5 | Inspect the payment record | Only `last4` and `transactionRef` are stored |

**Automated:** `payments, tickets and QR` (decline/retry), `booking holds and stock`
(free order).

## TC-5 — QR ticket, PDF, calendar and gate scan

**Covers:** FR-4, FR-5, BR-4–BR-6, acceptance criteria 6.

**Preconditions:** a confirmed booking with two tickets; staff assigned to the event.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Open a ticket | QR PNG, ticket code, holder, event info, PDF and calendar buttons |
| 2 | Download the PDF | A5 ticket with notches, perforation and QR |
| 3 | Add to calendar | Valid `.ics` with the event title, start/end and venue |
| 4 | Scan the QR in the scanner | Full-screen green `GRANTED` with holder and ticket type |
| 5 | Scan it again | Full-screen amber `ALREADY_USED` with the earlier check-in time |
| 6 | Modify one character of the token and scan | Red `INVALID` |
| 7 | Scan a valid ticket from another event | Red `WRONG_EVENT` |
| 8 | Cancel a booking and scan its ticket | Red `CANCELLED` |
| 9 | Scan while the event is `DRAFT` | `EVENT_NOT_ACTIVE` |
| 10 | Enter the ticket code in lower case, or the attendee email | Manual check-in resolves the right ticket |
| 11 | Scan the same QR ten times in parallel | Exactly one `GRANTED`, the rest `ALREADY_USED` |
| 12 | Sign in as an unassigned staff member and scan | 403 `FORBIDDEN` |

**Automated:** `payments, tickets and QR` (QR data/PDF/ICS, tampered, wrong event, concurrent
scans, case-insensitive code, email check-in, staff permission).

## TC-6 — Cancellation and refunds

**Covers:** FR-3.8, BR-7, acceptance criteria 8.

**Preconditions:** one confirmed booking inside the refund window and one event whose
deadline has passed.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Cancel the confirmed booking inside the window | `{ cancelled: true, refunded: true }`; tickets `CANCELLED`; `sold` decremented; payment `REFUNDED`; notification + email |
| 2 | Cancel after `startAt - refundDeadlineHours` | `REFUND_WINDOW_CLOSED` |
| 3 | Cancel a non-refundable event | `NOT_REFUNDABLE` |
| 4 | Cancel someone else's booking | 403 |
| 5 | Organizer cancels a published event | All confirmed bookings cancelled and refunded; attendees notified |

**Automated:** `cancellation and refunds` (2 tests).

## TC-7 — Dashboards, exports and administration

**Covers:** FR-6, acceptance criteria 7.

**Preconditions:** seeded data plus the bookings created in TC-3/TC-4.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Open the event dashboard | Tickets sold, revenue, occupancy, checked-in and pending match the database; charts render |
| 2 | Scan a ticket and wait 10 seconds | Checked-in count and gate marks increase without a manual refresh |
| 3 | Search attendees by name/code/email and filter by status | Correct paginated rows |
| 4 | Export CSV | UTF-8 CSV with header and one row per ticket, including check-in time and method |
| 5 | Open the organizer overview | Aggregates across the organizer's events only |
| 6 | Open admin stats, users and events | Counts by role/status; user role and activation changes apply |
| 7 | Trigger a booking, payment, cancellation and approval | Each creates the expected notification; mark one/all read |
| 8 | Switch to Arabic and dark mode, reload | Language, direction, dates and theme persist; no untranslated strings |

**Automated:** `dashboards and exports` (3), `notifications` (1), UI tests for countdown,
chips, ticket shape, empty/error states.

## Automated suite map

| Suite | File | Tests | What it proves |
| --- | --- | --- | --- |
| API | `backend/tests/api.test.ts` | 46 | Health, auth, RBAC, event lifecycle, poster upload restrictions, discovery, holds, payments, QR, check-in, refunds, dashboards, admin, notifications, 20-buyer race |
| UI | `frontend/src/lib/format.test.ts` | 5 | Countdown formatting, hours/days, map links |
| UI | `frontend/src/components/ui/ui.test.tsx` | 9 | Button states, status chips, ticket primitive, empty/error states |
| i18n | `scripts/check-i18n.cjs` | 502 keys | Every used key exists in both locales |

The API suite is self-contained: it resets a disposable SQLite database with
`prisma db push --force-reset` before running and does not touch `dev.db`.

## Known limitations

- Camera scanning needs a browser with camera permission and a physical camera; manual
  entry is the fallback and is fully covered by tests.
- SMTP is optional; without it mail is written to `backend/outbox` instead of being delivered.
- Lighthouse scores are not part of CI; accessibility is checked manually and through
  component tests.
- Docker images are provided but were not built in this environment (Docker is not installed
  on the development machine); the local SQLite path is verified by the test suite.
