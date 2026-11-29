# Deployment diagram

Two supported topologies: the zero-dependency local workflow (SQLite, Vite + tsx) used for
development and grading, and the Docker Compose stack that runs PostgreSQL, the compiled API
and the nginx-served production build.

```mermaid
flowchart TB
  Browser["Browser<br/>public · attendee · organizer · staff · admin"]

  subgraph Local["Local development · npm run dev"]
    Vite["Vite dev server<br/>localhost:5173"]
    ApiDev["Express API<br/>tsx watch · localhost:4000"]
    DevDb[("SQLite<br/>backend/prisma/dev.db")]
    DevFiles[("backend/uploads<br/>backend/outbox")]
    Vite -->|"VITE_API_URL"| ApiDev
    ApiDev --> DevDb
    ApiDev --> DevFiles
  end

  subgraph Compose["Docker Compose · docker compose up --build"]
    Web["frontend container<br/>nginx :5173 → :80<br/>static Vite build"]
    Api["backend container<br/>Node 20 · :4000<br/>prisma db push on start"]
    Pg[("PostgreSQL 16<br/>db:5432")]
    Volumes[("named volumes<br/>ems-uploads · ems-outbox")]
    Adminer["Adminer :8080<br/>profile: tools"]
    Web -->|"HTTP /api"| Api
    Api -->|"postgres://"| Pg
    Api --> Volumes
    Adminer -.-> Pg
  end

  SMTP["SMTP provider<br/>optional"]
  Disk["Ticket PDFs and QR images<br/>generated on demand"]

  Browser -->|"https://…:5173"| Vite
  Browser -->|"https://…:5173"| Web
  Browser -->|"https://…:4000/api"| ApiDev
  Browser -->|"https://…:4000/api"| Api
  ApiDev -.-> SMTP
  Api -.-> SMTP
  ApiDev -.-> Disk
  Api -.-> Disk
  Browser -.->|"GET /uploads/*"| DevFiles
  Browser -.->|"GET /uploads/*"| Volumes
```

## Notes

- **Local:** `npm run dev` starts both processes; `npm run db:migrate` and `npm run db:seed`
  prepare the SQLite file. No Docker or external service is required.
- **Compose:** the API image patches the Prisma provider to `postgresql` at build time
  (`PRISMA_PROVIDER=postgresql`) and runs `prisma db push` on start. Seed once with
  `docker compose exec backend npm run db:seed`.
- **Uploads and mail:** in Compose they live on named volumes so posters and outbox files
  survive container restarts. In production, mount object storage for posters and use a
  real SMTP provider.
- **Secrets:** `JWT_SECRET` and `QR_SECRET` must be supplied by the environment and rotated
  outside the repository. The API only trusts `FRONTEND_URL` for CORS in production.
- **TLS:** terminate HTTPS at a reverse proxy (nginx, Caddy, a cloud load balancer) in front
  of the web and API ports. The containers themselves speak plain HTTP.
