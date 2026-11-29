# Architecture

EMS is a two-application monorepo. The browser never talks to the database; every rule
(stock, refunds, QR signatures, RBAC, check-in) is enforced by the API.

```mermaid
flowchart LR
  subgraph Client["Browser · React 18 + Vite"]
    UI["Pages and components"]
    Q["TanStack Query cache"]
    I18N["i18next · EN / AR + RTL"]
    CAM["html5-qrcode camera"]
  end

  subgraph API["Node 20 · Express + TypeScript"]
    MW["helmet · cors · rate limit · morgan"]
    AUTH["JWT auth + role guards"]
    ROUTES["REST controllers"]
    SVC["Domain services"]
    CRON["node-cron · hold expiry"]
    MAIL["Mailer · SMTP or outbox"]
  end

  subgraph Data["Persistence"]
    PRISMA["Prisma Client"]
    DB[("SQLite by default<br/>PostgreSQL-compatible schema")]
    FILES["/uploads posters<br/>/outbox emails"]
  end

  UI --> Q -->|"HTTPS /api"| MW --> AUTH --> ROUTES --> SVC
  SVC --> PRISMA --> DB
  SVC --> MAIL --> FILES
  SVC --> FILES
  CRON --> SVC
  CAM -->|"decoded QR text"| Q
  I18N --- UI
```

## Backend layers

```mermaid
flowchart TB
  SERVER["server.ts<br/>listen + cron"] --> APP["app.ts<br/>middleware + /api"]
  APP --> R["routes/index.ts<br/>RBAC wiring"]
  R --> C["controllers<br/>parse + shape HTTP"]
  C --> S["services<br/>business rules + transactions"]
  S --> P["lib/prisma.ts<br/>single client"]
  S --> X["lib/security.ts<br/>JWT, bcrypt, HMAC"]
  S --> PDF["lib/pdf.ts"]
  S --> ICS["lib/ics.ts"]
  S --> M["lib/mailer.ts"]
  S --> T["booking.service.ts + payment.service.ts<br/>runTx: SQLITE_BUSY retry"]
```

## Frontend structure

```mermaid
flowchart LR
  MAIN["main.tsx"] --> PROV["Providers<br/>Query · Auth · Theme · Router"]
  PROV --> LAYOUT{"Route guard"}
  LAYOUT -->|public| PUB["Home · Events · Event · Auth"]
  LAYOUT -->|attendee| ATT["Tickets · Booking · Checkout · Profile"]
  LAYOUT -->|organizer| ORG["Overview · Events · Wizard · Dashboard · Attendees"]
  LAYOUT -->|staff| SCAN["Scanner"]
  LAYOUT -->|admin| ADM["Overview · Users · Approvals · Events"]
  ATT & ORG & SCAN & ADM --> CLIENT["lib/api.ts · typed Axios"]
  CLIENT --> API["Express API"]
```

## Runtime topology

```mermaid
flowchart LR
  B["Browser :5173"] -->|"Vite dev server"| SPA["React bundle"]
  SPA -->|"VITE_API_URL"| E["Express :4000/api"]
  E --> DB[("backend/prisma/dev.db")]
  E --> UP["backend/uploads"]
  E --> OB["backend/outbox"]
  E -.->|"optional SMTP"| SMTP["Mail provider"]
```

In production the React build is static files served by any web server, and the API runs
as a normal Node process. Only `VITE_API_URL` changes.
