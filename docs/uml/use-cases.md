# Use cases

```mermaid
flowchart LR
  A(["Attendee"])
  O(["Organizer"])
  S(["Gate staff"])
  AD(["Admin"])

  subgraph Public["Public"]
    P1["Browse and search events"]
    P2["Read event details"]
    P3["Register / sign in"]
    P4["Reset password"]
  end

  subgraph Attendee["Attendee"]
    A1["Hold tickets"]
    A2["Pay (simulated card)"]
    A3["View ticket + QR"]
    A4["Download PDF / calendar"]
    A5["Cancel and refund"]
    A6["Read notifications"]
  end

  subgraph Organizer["Organizer"]
    O1["Create and edit event"]
    O2["Configure ticket types"]
    O3["Publish event"]
    O4["Assign gate staff"]
    O5["Watch live dashboard"]
    O6["Search and export attendees"]
  end

  subgraph Gate["Gate"]
    G1["Scan QR"]
    G2["Manual code or email lookup"]
  end

  subgraph Admin["Administration"]
    D1["Approve organizers"]
    D2["Approve or unpublish events"]
    D3["Manage users and roles"]
    D4["Platform statistics"]
  end

  A --> P1 & P2 & P3 & P4
  A --> A1 --> A2 --> A3 --> A4
  A --> A5 & A6

  O --> P3
  O --> O1 --> O2 --> O3
  O --> O4 & O5 & O6
  O --> G1 & G2

  S --> P3
  S --> G1 & G2

  AD --> D1 & D2 & D3 & D4
  AD --> G1 & G2

  D1 -.->|"unlocks direct publishing"| O3
  D2 -.->|"approves PENDING_APPROVAL"| O3
```

## Role matrix

| Capability | Attendee | Organizer | Staff | Admin |
| --- | :-: | :-: | :-: | :-: |
| Browse published events | ✓ | ✓ | ✓ | ✓ |
| Hold / pay / own tickets | ✓ | ✓ | – | ✓ |
| Create and edit own events | – | ✓ | – | ✓ |
| Configure tickets and staff | – | ✓ | – | ✓ |
| Scan at the gate | – | own events | assigned events | any event |
| Event dashboard and CSV | – | own events | – | any event |
| Approve organizers / events | – | – | – | ✓ |
| Manage users and roles | – | – | – | ✓ |

## Guard rails

- An organizer who is not approved can publish, but the event lands in
  `PENDING_APPROVAL` until an admin approves it.
- A staff member only sees assigned events in the scanner, and the API rejects scans for
  any other event even if the QR is valid.
- Admins cannot change their own role or deactivate their own account.
- Attendees cannot reach organizer or admin routes, and the API enforces the same rule
  independently of the UI.
