# EMS design plan — "the box office"

## The idea

Every event platform sells the same thing: a ticket. EMS is built around the physical
admission ticket — the perforated stub, the notch cut into the paper, the gate light that
floods the scanner. The interface is quiet, paper-like and confident; the ticket is the one
memorable object, and the tear at booking confirmation and the scanner flood are the only
orchestrated moments.

## Tokens

### Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Ink | `#15173B` | page `#0E1030`, surfaces `#16183F` / `#1E2150` | text, dark page, ticket printing |
| Ultramarine | `#3B3BF5` | `#7A7AFF` | primary action, links, focus ring |
| Paper | `#F7F7FB` | — | page background |
| Stub | `#FFFFFF` | `#1E2150` | ticket and card surface |
| Mist | `#ECECFA` | `#2A2D63` | borders, quiet surfaces |
| Marigold | `#FFB81F` | `#FFC64A` | price, "last tickets", admit-one marker |
| Granted | `#12A66A` | `#2FD08D` | successful gate |
| Used | `#E58A00` | `#FFA733` | already used |
| Invalid | `#D93A3F` | `#FF6B70` | invalid / cancelled / wrong event |

No gradients, no cream, no neon. Status always pairs colour with a word.

### Type

- English display: **Bricolage Grotesque** 600–800, tracking `-0.02em`; body: **Plus Jakarta Sans** 400–600.
- Arabic: **IBM Plex Sans Arabic** 400–700 for both roles; no letter-spacing, line-height 1.8.
- Scale 14 / 16 / 20 / 28 / 40 / 64. Prices, counts, dates use `font-variant-numeric: tabular-nums`.
- Line length capped at 68ch for prose.

### Shape, space, depth

- Ticket radius 14px with real semicircular notches and a dashed perforation; inputs and buttons 10px; chips 999px.
- 4px base spacing unit; section rhythm 48/72/96px.
- Borders 1px Mist. Shadows only for dialogs, menus and the torn ticket moment.
- Focus ring: 2px Ultramarine with 2px offset, visible on keyboard focus only.

### Motion

- One booking-confirmation sequence: ticket slides out of the order panel, stub tears along the perforation, then settles. `prefers-reduced-motion` → fade only.
- Scanner result: full-screen gate light, no other movement. Everything else ≤ 150ms functional transitions.

## Layout concept

Left-aligned (right-aligned in RTL), generous margins, content max 1240px. The ticket shape
appears at three sizes: featured (home), standard (grid), compact (my tickets). Nothing else
gets the notch treatment, so the metaphor stays legible.

```
HOME (desktop)
┌──────────────────────────────────────────────────────────────┐
│ EMS   Browse  How it works            Search   AR  ◐  Account │
├──────────────────────────────────────────────────────────────┤
│  The whole city,                                           ╱ │
│  one ticket away.                                        ╱   │
│  [ search ................ ] [ category ▾ ] [ date ▾ ]  ┌──┐ │
│                                                          │NEXT│ │
│                                                          │ UP │ │
│  Happening soon                                          └──┘ │
│  ┌────────────────────────────┐ ┌───────────────┐ ┌─────────┐│
│  │ featured ticket (span 7)   │ │ ticket (5)    │ │ ticket  ││
│  │ title · venue · date       │ │               │ │         ││
│  │ ·························· │ │               │ │         ││
│  │ EGP 750            [stub]  │ │               │ │         ││
│  └────────────────────────────┘ └───────────────┘ └─────────┘│
└──────────────────────────────────────────────────────────────┘
```

```
EVENT DETAILS
┌──────────────────────────────────────────────────────────────┐
│ ← All events                                                 │
│ ┌─────────────────────────────┐  ┌─────────────────────────┐ │
│ │ cover image                 │  │ ticket picker (sticky)  │ │
│ │                             │  │ ○ General  EGP 250      │ │
│ │                             │  │ ○ VIP      EGP 750      │ │
│ │ title, date, venue, map     │  │ ······················· │ │
│ │ description                 │  │ Total       EGP 500     │ │
│ │                             │  │ [ Book 2 tickets ]      │ │
│ └─────────────────────────────┘  └─────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

```
MY TICKET / BOOKING CONFIRMED
┌───────────────────────────────┐
│ ▌ EMS · ADMIT ONE             │
│                               │
│ Cairo Jazz Festival           │
│ 12 Jun 2026 · 20:00           │
│ Cairo Opera House             │
│ ····························· │  ← perforation
│ GENERAL ADMISSION             │
│ Amira Hassan        ┌───────┐ │
│ EMS-ev123-a1b2c3    │  QR   │ │
│                     └───────┘ │
│ [PDF]  [Add to calendar]      │
└───────────────────────────────┘
```

```
ORGANIZER DASHBOARD (desktop, sidebar)
┌──────────┬───────────────────────────────────────────────────┐
│ EMS      │ Cairo Jazz Festival        live · updated 4s ago   │
│ Overview │                                                   │
│ Events   │  EGP 128,400       1,240 sold      62% occupancy  │
│ Staff    │  revenue           of 2,000        386 checked in │
│          │  ┌───────────────────────────────┬──────────────┐ │
│          │  │ sales by day (line)           │ by ticket    │ │
│          │  │                               │ type (bars)  │ │
│          │  └───────────────────────────────┴──────────────┘ │
│          │  gate  ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▯▯▯▯▯  386 / 620 admitted   │
│          │  recent bookings table                            │
└──────────┴───────────────────────────────────────────────────┘
```

```
SCANNER (mobile, full height)
┌─────────────────────┐
│ Cairo Jazz Fest ▾   │
│ ┌─────────────────┐ │
│ │   camera +      │ │
│ │   frame guide   │ │
│ └─────────────────┘ │
│ 386 / 620 admitted  │
│ ▮▮▮▮▮▮▮▮▮▯▯▯▯▯▯    │
│ Last scans          │
│ ✓ Amira · GA  20:41 │
│ ! Omar · VIP  20:40 │
│ [ Enter code ]      │
└─────────────────────┘
```

## Principles

1. **One object, three sizes.** The ticket is the identity. Nothing else is notched, torn or rotated.
2. **Paper, not glass.** Flat surfaces, hairline borders, no glassmorphism, no floating cards with shadows.
3. **Numbers behave like box-office numbers.** Tabular figures, direct labels on charts, no legends where a label fits.
4. **The gate is the loudest screen.** Scanner results flood the screen; every other page stays calm.
5. **Copy is signage.** Sentence case, active verbs, the toast repeats the button verb. Arabic is written, not translated.
6. **RTL is a first-class layout.** Logical properties throughout; the ticket stub mirrors; numerals stay Latin.

## Review against the brief

- The brief warns against four identical shadowed KPI cards. Revised: the dashboard uses one
  oversized revenue figure, a flat Mist band for the secondary metrics, and an admit-marks
  strip instead of a progress ring.
- The brief warns against stock-photo heroes and gradient blobs. Revised: the hero has no
  image at all — a live "next up" ticket with countdown is the visual anchor.
- The brief warns against ALL-CAPS tracked eyebrows. Revised: section labels are sentence-case
  and sit in the display face, not as tracked micro-labels.
- The brief asks for varied grid spans. Revised: the home grid is a 12-column rhythm
  (7/5, 4/4/4, 5/7), never a uniform three-up.
- Ticket notches must not look like a gimmick on every surface. Revised: only `<TicketShape>`
  renders notches; all other surfaces are plain bordered rectangles.
- The tear animation risks being cute. Revised: it plays once, only after a real payment
  succeeds, and becomes a fade under reduced motion.
