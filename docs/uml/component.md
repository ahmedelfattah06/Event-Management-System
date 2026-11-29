# Component diagram

EMS is a two-application monorepo. The React client talks to the Express API over JSON/HTTP;
the API is the only component that touches the database, the file system and external
services. The payment gateway is simulated in-process, and email degrades to the outbox when
SMTP is not configured.

```mermaid
flowchart LR
  subgraph Client["Client tier · browser"]
    Web["Web app<br/>React 18 + Vite"]
    Router["Router + route guards"]
    Query["TanStack Query cache"]
    I18N["i18next<br/>EN / AR + RTL"]
    Scan["Scanner<br/>html5-qrcode + manual entry"]
    Web --> Router
    Router --> Query
    Web --> I18N
    Scan --> Query
  end

  subgraph API["Application tier · Express + TypeScript"]
    HTTP["HTTP entry<br/>helmet · cors · rate limit · morgan"]
    MW["Auth middleware<br/>JWT + RBAC + ownership"]
    Routes["Routes<br/>/auth /events /bookings /payments<br/>/tickets /checkin /admin /notifications"]
    Services["Domain services<br/>Auth · Event · Booking · Payment<br/>Ticket · Checkin · Dashboard · Admin"]
    Validation["Zod validation"]
    PDF["Ticket renderer<br/>PDF + ICS"]
    Cron["node-cron<br/>hold expiry + event completion"]
    HTTP --> MW --> Routes
    Routes --> Validation
    Routes --> Services
    Services --> PDF
    Cron --> Services
  end

  subgraph Data["Persistence"]
    Prisma["Prisma Client"]
    DB[("SQLite by default<br/>PostgreSQL optional")]
    Files["uploads/ posters<br/>outbox/ mail"]
    Prisma --> DB
  end

  subgraph External["External systems"]
    Pay["Payment gateway<br/>simulated"]
    Mail["SMTP provider<br/>optional"]
  end

  Query -->|"HTTPS · /api"| HTTP
  Services -->|"SQL + transactions"| Prisma
  API --> Files
  Services -->|"card result"| Pay
  Services -->|"sendMail"| Mail
  Mail -.->|"no SMTP"| Files
```

## Interfaces

| Provider | Interface | Consumer |
| --- | --- | --- |
| Web client | REST/JSON at `VITE_API_URL`, Bearer JWT | API `HTTP` |
| API routes | typed request/response contracts documented in `backend/docs/API.md` | Web client |
| Domain services | functions such as `createBooking`, `checkout`, `checkin` | controllers and cron |
| Prisma | typed data access + `$transaction` / `$executeRaw` | services |
| Mailer | `sendMail` (SMTP or outbox file) | booking, payment, auth services |
| Scanner | decoded QR text or manual code | `POST /checkin`, `/checkin/manual` |

The service layer is intentionally the only place with business rules; routes parse input,
call one service function and shape the response.
