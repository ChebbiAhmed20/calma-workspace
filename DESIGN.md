---
name: Calma WorkSpace
description: Book a free room for a slot, chosen like a place to stay.
colors:
  action-blue: "#0a5fc7"
  action-blue-pressed: "#084ea5"
  action-blue-wash: "#eaf2fd"
  ink: "#1b1c1f"
  graphite: "#45474d"
  slate: "#5f6168"
  hairline: "#e6e6e9"
  field-stroke: "#d5d6da"
  mist: "#f1f2f4"
  page-tint: "#fbfbfc"
  white: "#ffffff"
  free-green: "#1c7c4b"
  pending-amber: "#b86e00"
typography:
  display:
    fontFamily: "General Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "General Sans, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  title:
    fontFamily: "General Sans, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.035em"
  body:
    fontFamily: "General Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    letterSpacing: "-0.005em"
  body-sm:
    fontFamily: "General Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  label:
    fontFamily: "General Sans, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
rounded:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "18px"
  xl: "24px"
  pill: "999px"
spacing:
  hair: "4px"
  tight: "8px"
  snug: "12px"
  card: "24px"
  grid: "28px"
  section: "28px"
  gutter: "40px"
  grid-row: "40px"
  column-gap: "72px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.white}"
    rounded: "{rounded.xl}"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-pressed}"
  button-default:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
  nav-link:
    textColor: "{colors.graphite}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 16px"
  nav-link-active:
    backgroundColor: "{colors.mist}"
    textColor: "{colors.ink}"
  search-pill:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.pill}"
    padding: "6px 6px 6px 8px"
  availability-chip:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "6px 11px"
  room-photo:
    backgroundColor: "{colors.mist}"
    rounded: "{rounded.lg}"
  booking-card:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.xl}"
    padding: "24px"
    width: "380px"
  panel:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "24px"
  badge-pending:
    backgroundColor: "rgb(184 110 0 / 0.1)"
    textColor: "{colors.pending-amber}"
    rounded: "{rounded.xl}"
  badge-confirmed:
    backgroundColor: "rgb(28 124 75 / 0.1)"
    textColor: "{colors.free-green}"
    rounded: "{rounded.xl}"
---

# Design System: Calma WorkSpace

Source of truth in code: `frontend/src/theme.ts` (Mantine tokens) and `frontend/src/styles.css` (`--calma-*` properties and the named classes). Pages use theme values (`c="dimmed"`, `color="green"`), never raw hex.

## Overview

**Creative North Star: "A room like a place to stay"**

Calma is a browse-and-book surface, not an admin dashboard: search pill on top, a grid of square photo cards, a room page with a booking card beside it. The finish is crisp white, ink text, generous air and one vibrant blue that only ever means "act". Status speaks in two quiet colours: green for free or confirmed, amber for waiting on payment.

Desktop only, French UI. Density is low: four cards a row, 28px gutters, 72px between the room content and the booking column. Depth is soft and ambient; edges are rounded; icons are thin Tabler line icons.

**Key Characteristics:**
- White ground, ink text, mist for quiet surfaces, hairline rules.
- One action colour (blue) on buttons, the chosen slot and focus rings only.
- Pills for everything you press or filter; 18px corners on photos and panels.
- General Sans throughout, tight large headings, tabular numerals for times and prices.
- One page entrance (`calma-rise`), everything else is a 120–200ms state change.

## Colors

A neutral grey ramp carries the page; blue, green and amber each hold one meaning.

### Primary
- **Action Blue**: primary buttons, the search button, the chosen hours on the day bar, focus outlines, text selection wash (blue-1). Pressed/hover shade is the next step down.

### Secondary
- **Free Green**: "Libre…" chip dot, "Confirmée" badge, success toasts, the booking confirmation check.
- **Pending Amber**: "Paiement en attente" badge and the "Occupée jusqu’à…" chip dot.

### Neutral
- **Ink**: all primary text, headings, the selected type tab underline, active nav text, the sky half of the logo.
- **Graphite** (gray-7): nav links at rest, search values, secondary body copy.
- **Slate** (gray-6): `c="dimmed"` meta lines, type tabs at rest.
- **Hairline** (gray-2): top bar bottom border, section dividers, panel borders, search-pill segment rules.
- **Field Stroke** (gray-3): booking fieldbox borders and dividers.
- **Mist** (gray-1): photo placeholder ground, nav hover/active pill, empty-state icon wells.
- **Page Tint** (gray-0): table row hover only. The page itself is pure white.

Red (Mantine default) is reserved for errors: alerts, error toasts, a chosen slot that collides with a booking, destructive confirm buttons.

**The One Blue Rule.** Blue means "you can act here" or "your choice". Never use it for decoration, headings or status.

**The Two Status Rule.** Free/confirmed is green, waiting is amber, cancelled or closed is grey. No other status colours.

## Typography

**Font:** General Sans 400/500/600 from the Fontshare CDN (`frontend/index.html`), falling back to system-ui.

**Character:** a clean modern grotesk set tight at size, relaxed at body.

### Hierarchy
- **Display** (h1): page titles ("Mes réservations", room name). Auth pages use 30px.
- **Headline** (h2): the Explorer result-count heading.
- **Title** (h3): room page sections (equipment, day hours).
- **Body** (md, 15px) and **body-sm** (sm, 14px): copy and card meta. lg 17px for the booking banner title; xl 20px for the booking card price.
- **Label** (xs, 13px, 600): availability chip, search-pill field labels. Booking fieldbox labels are 11.5px/600.

Headings h1–h3 carry `letter-spacing: -0.035em` and `text-wrap: balance`. Body tracking is -0.005em. Weights in use: 400 body, 500 buttons/nav/tabs/badges, 600 headings, names and prices.

**The Tabular Numbers Rule.** Times, prices, counts and capacities use `.calma-num` (`tabular-nums`).

**The Sentence Case Rule.** No uppercase labels, no letter-spaced kickers or eyebrows. Badges set `tt="none"`.

## Layout

- **Shell:** sticky 72px top bar, then `main`; both are 1280px max width, centred, 40px side gutters. Main has 36px top and 80px bottom padding.
- **Top bar:** logo left, role navigation centred, account menu right.
- **Explorer:** centred search pill, type tabs (32px apart), a hairline rule with 28px above the result heading, then a 4-column grid (28px column gap, 40px row gap). Cards are 20:19 photos.
- **Room page:** back link, h1, a 21:8 hero photo (160px placeholder strip without photo), then a two-column grid `minmax(0, 1fr) 380px` with 72px gap. The booking card is `position: sticky; top: 100px`. Sections stack with 28px padding and hairline rules between them; a 4-column stats row sits under the photo.
- **Auth:** one centred 420px column, 44px logo mark, title and subtitle centred.
- **Agent home:** a 560px text column, no grid.
- Desktop only; no responsive breakpoints are defined.

## Elevation & Depth

Flat white surfaces separated by hairlines; shadow appears only where something floats over the page.

- **xs** `0 1px 2px rgb(27 28 31 / .06)`: minimal lift.
- **sm** layered 2px/8px: small raised controls.
- **md** `0 6px 20px -8px rgb(27 28 31 / .18)`: the search pill.
- **lg** `0 18px 44px -18px rgb(27 28 31 / .3)`: the booking card and menus.
- **xl** `0 40px 80px -40px rgb(27 28 31 / .35)`: reserved for large overlays.
- Availability chip: `0 2px 8px rgb(27 28 31 / .14)` so it reads on any photo.
- Overlays (modal, drawer): ink scrim at 35% with 2px blur.
- Top bar: 92% white with `saturate(1.6) blur(12px)`.

**The Float-Only Rule.** Panels and cards in the flow carry a hairline border, not a shadow. Only the search pill, booking card, chip, menus and overlays are lifted.

## Shapes

Soft, consistent corners: 12px inputs and fieldboxes, 18px photos, panels and Paper, 24px booking card and buttons, full pills for nav links, chips, badges, the search bar and icon buttons. Day-bar hour cells use 10px. Borders are 1px hairlines; the type tab and Mantine tabs mark selection with a 2px ink underline. The logo is a circle split ink over blue with a white sun at centre.

## Components

### Buttons
- **Shape:** full pill (24px radius token), weight 500.
- **Primary:** blue fill, white text. `size="lg"` full width in the booking card; 48px tall in the search pill with a search icon.
- **Default:** white with grey stroke, for secondary actions ("Effacer la recherche", "Réessayer").
- **Light grey:** row actions such as "Annuler" on a reservation.
- **Destructive:** default variant with red text, then a red confirm in `ConfirmDialog`.
- **States:** press scales to 0.98; loading uses Mantine's spinner. Leading icons only, never trailing arrows.

### Navigation
- Nav links: 40px pills, graphite text; hover and `aria-current="page"` both get a mist pill and ink text; `:focus-visible` gets a 2px blue outline offset 2px.
- Account menu: ink avatar with initials, first name, chevron; dropdown shows name, email, role, then "Se déconnecter".

### Search pill
Five-track grid (Quand, Arrivée, Départ, Personnes, button) inside one pill; segments divided by hairlines, label 13px/600 ink over a borderless 15px value. Field errors drop to 12px under the segment.

### Type tabs
Icon (22px, stroke 1.5) over label, slate at rest; hover adds a gray-3 underline; selected (`aria-pressed="true"`) is ink with an ink underline.

### Room card
Whole card is one link (`aria-label` = room name, 4px blue focus offset). 20:19 photo, 18px corners, fades in on load and scales 1.03 on hover. White availability chip top-left: coloured dot plus ink label ("Libre jusqu’à 16:15", "Occupée jusqu’à…", "Complet pour aujourd’hui", "Libre de 09:00 à 11:00"). Below: name (600) and capacity with a users icon, then type and equipment count, then price "15,50 DT / heure".

### Room photo
Uploaded photo (JPEG, PNG or WebP, 5 Mo max) or a mist placeholder with the room type's line icon (gray-4, stroke 1.3) and an `aria-label` "…, sans photo".

### Day bar
One cell per hour, 44px tall: blue-0 free, diagonal grey hatch busy, blue-6 chosen, red-6 chosen-but-busy, 45% opacity for past hours. Hour labels below in xs tabular numerals. Decorative (`aria-hidden`); a text summary sits under it.

### Booking card
White, 24px radius, lg shadow, 24px padding. Price heading (xl/600 with "/ heure" dimmed), an Airbnb-style fieldbox (gray-3 stroke, 12px radius, two-column rows, 11.5px labels), errors in a red light Alert, the full-width primary button "Réserver {salle}", a centred note that nothing is paid now, and an estimate block under a hairline.

### Badges and status
Light variant, pill, sentence case, weight 500, size lg. "Paiement en attente" amber, "Confirmée" green, "Annulée" grey. Room-type and equipment badges are grey with gray-8 text.

### Reservations tabs
Mantine Tabs in ink: À venir, Passées, Annulées (15px/500). After booking, a hairline panel banner shows a green check, the slot, and the real lifecycle steps Réservée, Payée, Confirmée.

### States and feedback
- Loading: skeletons with a 1.4s shimmer, `aria-busy`.
- Empty: centred mist icon well (44px), 600 title, dimmed hint.
- Error: red icon well, "Le chargement a échoué", message, "Réessayer"; `role="alert"`.
- Toasts: bordered, green check (3.5s) or red alert (6s).
- Confirm dialog: centred 18px modal with pop transition.

## Do's and Don'ts

### Do:
- **Do** write sentence-case French with the typographic apostrophe (’) and real ellipsis (…).
- **Do** keep money as "15,50 DT" via `Money` and times in tabular numerals.
- **Do** say plainly what happens about payment: nothing is paid at booking, the booking waits until payment, the total is an estimate fixed at payment.
- **Do** give every async view its loading, empty and error state from `StateViews`.
- **Do** put `aria-live="polite"` on headings whose text changes with results (Explorer count, reservation list).
- **Do** add visually hidden words where an icon carries meaning (" personnes au plus" after the capacity number).
- **Do** use `:focus-visible` with a 2px blue outline on every custom control; keep Mantine's `focusRing: 'auto'`.
- **Do** use `calma-rise` (420ms, 6px rise) once per page entrance and keep state transitions at 120–200ms on the `cubic-bezier(0.22, 1, 0.36, 1)` curve.
- **Do** honour `prefers-reduced-motion`: the global rule collapses animations and transitions to 0.01ms.

### Don't:
- **Don't** use blue for anything that is not an action or the user's choice.
- **Don't** set labels in all caps or add eyebrows or kickers above headings.
- **Don't** join meta with middle dots; use commas or separate lines.
- **Don't** put arrows on buttons.
- **Don't** add shadows to in-flow cards or panels; use the hairline.
- **Don't** bring back the sidebar-and-tables dashboard as the client's first view.
- **Don't** claim a price is final or that payment happened when it has not.
