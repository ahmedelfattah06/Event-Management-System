# UML documentation

Every diagram below is written in Mermaid so it renders on GitHub and stays next to the code
it describes. The diagrams were derived from `backend/prisma/schema.prisma`, the service
layer and the REST routes — not from an older design.

| Diagram | File | What it shows |
| --- | --- | --- |
| Architecture | [architecture.md](architecture.md) | Client / API / data tiers, backend layers, frontend structure, runtime topology |
| Use cases | [use-cases.md](use-cases.md) | Actors and the public, attendee, organizer, staff and admin use cases |
| Class | [class.md](class.md) | Domain classes, service classes, multiplicities and status values |
| Object | [object.md](object.md) | Snapshot of a confirmed two-ticket booking with one gate scan |
| Activity | [activity.md](activity.md) | Event creation + approval, booking + payment + QR, gate check-in |
| Sequences | [sequences.md](sequences.md) | Booking/payment, gate scan, refund, hold expiry, create event, dashboard |
| States | [states.md](states.md) | Event, booking, ticket and payment state machines |
| Component | [component.md](component.md) | Components, provided/required interfaces, external systems |
| Deployment | [deployment.md](deployment.md) | Local dev and Docker Compose topologies, volumes, TLS boundary |
| ERD | [erd.md](erd.md) | Tables, relations, keys and invariants |

## Rendered diagram package

[`diagrams/`](diagrams/README.md) contains the same set as PNG images plus one combined PDF,
which is convenient for the written report and for importing into Lucidchart:

- `diagrams/EMS_All_Diagrams.pdf` — all 14 diagrams in one file
- `diagrams/png/` — one PNG per diagram
- `diagrams/source/` — Mermaid (`.mmd`) and Graphviz (`.dot`) sources

The Mermaid files in this directory are the source of truth for the built system; the PNGs
are presentation renderings.
