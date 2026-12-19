# UX Specification

**Core Principle:** *Calm and uncluttered. One purpose per screen. Anything secondary goes on its own page, sheet, or step.*  
**Companion docs:** [design-system.md](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-system.md) · [frontend-architecture.md](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/frontend-architecture.md)

---

## 1. Information Architecture & Navigation Model

### 1.1 Sitemap

```mermaid
flowchart TD
  HOME["Explore Map (/)"]
  HOME --> FILTER["Filter Sheet (overlay)"]
  HOME --> AREA["Area Picker Sheet (overlay)"]
  HOME --> DETAIL["Event Detail (/events/:id)"]
  HOME --> CREATE["Create Event Wizard (/events/new)"]
  HOME --> PROFILE["Profile (/profile)"]
  HOME -.->|"M4 config flag"| WISHES["Wishes (/wishes)"]

  DETAIL --> ORG["Organizer Profile (/users/:id)"]
  DETAIL --> EDIT["Edit / Cancel / Delete (/events/:id/edit)"]
  DETAIL --> DIR["External Maps App (Google / Waze / geo:)"]
  DETAIL --> REPORT["Report Modal (M2)"]

  CREATE -->|"If signed out"| AUTH["Sign In / OTP (/auth)"]
  PROFILE -->|"If signed out"| AUTH
  PROFILE --> SETTINGS["Settings (/settings)"]
  PROFILE --> ADMIN["Admin Console (/admin, role=admin)"]
  SETTINGS --> BLOCKS["Blocked Users List (M2)"]
  SETTINGS --> DELACC["Delete Account Dialog (M2)"]

  WISHES --> WISHNEW["Post a Wish (M4 sheet/page)"]
  WISHES -->|"Host this event"| CREATE
```

### 1.2 Navigation Model

- **Mobile (`< 900px`):** Fixed `64px` bottom navigation bar shown **only on top-level tabs**:
  - **M1–M3 (3 tabs):** `Explore` (map + list), `Create` (launches 3-step wizard), `Profile` (my events, saved later, link to settings & admin).
  - **M4 (4 tabs, controlled by `config.activeNiche.wishesEnabled`):** `Explore`, `Wishes`, `Create`, `Profile`.
  - **Hidden** on focused routes (`/events/:id`, `/events/new`, `/events/:id/edit`, `/auth`, `/users/:id`, `/settings`, `/admin`) so every secondary screen gets full vertical breathing room and a simple top `← Back` bar.
- **Desktop (`>= 900px`):** Persistent split-pane layout on `/`:
  - Left side pane (`400px` wide, `--color-bg-canvas` with scrollable event cards and compact top nav strip `Pano | Explore | Create | Profile`).
  - Right pane (`flex: 1`) renders the full-height interactive MapLibre canvas with floating search/filter pill and recenter control.
  - Secondary pages (`/events/:id`, `/events/new`, `/settings`, `/admin`) render centered (`max-width: 680px` reading/form width; `max-width: 960px` for `/admin`) over calm `#F7F5F0` / `#161918` canvas.

---

## 2. Screen Inventory

### 2.1 M0 & M1 Screens (Detailed Specs + Wireframes)

*(Note: ASCII wireframes depict spatial layout and whitespace—cards are tonal borderless surfaces on canvas, never heavy outlined boxes.)*

#### S0 — M0 Proof-of-Map Canvas (`/` minimal stage)
- **Purpose:** Validate Lusaka self-hosted PMTiles and clickable pins.
- **Single primary action:** Tap any pin to preview its title and area.
- **Content shown:** Full-screen Lusaka map, compact recenter button, subtle area label pill, clickable pins, minimal bottom peek preview bar when a pin is tapped.
- **Moved elsewhere:** Full event feed, filters, auth, creation (introduced in M1).
- **States:** *Loading:* neutral `#F2EFE9`/`#1B1F1D` canvas + subtle loading pill. *Empty:* `"No events pinned yet"`. *Error:* `"Map tiles couldn't load — Retry"`. *Offline:* cached tiles stay visible + muted notice.

```text
  [ Pano · Lusaka ]

              (o) Roma

        (o)          (o) Mass Media
            (●)
         EastPark

                         [◎]  (recenter)

  ~~~ Peek Preview Sheet ~~~
    Lusaka Python Meetup
    Sat 10:00 · BongoHive Consult
    View details  ›
```

#### S1 — Explore Map + Bottom Sheet (`/`, Home)
- **Purpose:** Discover nearby events visually or by scrolling.
- **Single primary action:** Tap an event card or pin to inspect details.
- **Content shown:** Full-screen map, floating Search + Filter icon pill, recenter button (`Near me` triggers permission only on tap), draggable 3-snap Bottom Sheet with count (`"8 events in view"`) and poster-forward cards.
- **Moved elsewhere:** Filter chips → Filter Sheet (`S2`). Area directory → Area Picker Sheet (`S3`). Full description/directions → Event Detail (`S4`).
- **States:** *Loading:* 3 card skeletons in sheet; existing pins dim to 70% while panning. *Empty:* Calm Empty State inside sheet (`"No events in this area"` + `"Reset filters"` or `"Zoom out"`). *Error:* Inline retry bar inside sheet. *Offline:* Amber-ochre banner (`"Offline — showing events from 12 min ago"`).

```text
  ( Q Search events or landmarks  | ≡• )

          (o) 3            (o)

                (●) Active
          (o)                  (o)

                                [◎]

  ─── drag handle ────────────────────
  8 events near Lusaka        · Filter

   [ 16:10 Poster Image / Typographic ]
   Sat, 20 Dec · 10:00
   Lusaka Python Meetup
   BongoHive · EastPark business block
   (Tech Meetup)  (Workshop)

   [ 16:10 Poster Image / Typographic ]
   Sun, 21 Dec · 15:00
   Acoustic Courtyard Session
   Alliance Française · Opp. Justice gate
  ────────────────────────────────────
   Explore        + Create     Profile
```

#### S2 — Filter Sheet (Overlay Sheet on `/`)
- **Purpose:** Narrow events by date, distance, and niche tags without cluttering the map.
- **Single primary action:** `"Show X events"` (`Primary` button at bottom).
- **Content shown:** Date range options (`Upcoming`, `Today`, `This weekend`, `Custom dates`), Distance radius pills (`3 km`, `5 km`, `15 km`, `30 km`, `Any`), Curated tag chips loaded from active niche config, subtle `"Clear all"` text button in header.
- **Moved elsewhere:** Free-text landmark search stays in the floating search pill.
- **States:** *Loading:* Tag chip skeletons. *Empty:* Disables `"Show 0 events"` or keeps tappable to show helpful empty state. *Error:* Keeps previous active filters. *Offline:* Filters locally over cached snapshot.

```text
  ─── drag handle ────────────────────
  Filters                   Clear all

  When
   (Upcoming) (Today) (This weekend)
   (Custom range...)

  Distance from map center
   (3 km) (5 km) (15 km) (30 km)

  Topics · Tech, Creative & Builders
   (Tech Meetup) (Workshop)
   (Design & Art) (Founders & Pitch)
   (Coworking) (Book & Film Club)

  [      Show 6 events (Primary)     ]
```

#### S3 — Area Picker Sheet (Overlay on `/`)
- **Purpose:** Let visitors jump straight to a Lusaka neighborhood or landmark without GPS or paid geocoding.
- **Single primary action:** Tap an area row to pan map there.
- **Content shown:** Search input (`"Type a neighborhood like Kabulonga"`), `"Use my current location"` row (requests browser geolocation *only* on tap), scrollable list of seeded Lusaka areas separated by `1px` dividers.
- **Moved elsewhere:** Event results stay on the Explore screen.
- **States:** *Loading:* 5 skeleton rows. *Empty:* `"No matching neighborhood found — try panning the map"`. *Error:* Geolocation denied copy (`"Location blocked — pick an area below"`). *Offline:* Searches cached area list locally.

```text
  ← Choose area
  [ Kabulonga                        ]

  ◎  Use my current location
  ────────────────────────────────────
  Kabulonga
  Centro · Kabulonga Mall            ›
  ────────────────────────────────────
  Mass Media
  EastPark · Arcades · Manda Hill    ›
  ────────────────────────────────────
  Longacres
  Alliance Française · Los Angeles   ›
```

#### S4 — Event Detail (`/events/:eventId`)
- **Purpose:** Give attendees everything needed to decide and physically find the event.
- **Single primary action:** `"Get directions"` (`Primary` pill button, opens Google Maps deep-link).
- **Content shown:** Top `← Back` + subtle overflow `···` (Share link, Report M2, Edit if owner), Full `16:10` cover poster (or calm typographic poster), Cancelled banner if cancelled, Title (`Fraunces` Display), Date & Time (`Africa/Lusaka`, `tabular-nums`), Venue Row with prominent **`landmarkHint`**, Mini static-feel map preview showing pin, Description, Niche tags, Organizer row (links to `/users/:id`), secondary `"Waze"` / `"Open in maps app"` link (M3 `geo:` link).
- **Moved elsewhere:** Editing → `/events/:id/edit`. Organizer past events → `/users/:id`. Report form → Report Modal (`M2`).
- **States:** *Loading:* Hero + 4-line text skeleton. *Empty/404:* `"This event isn't available anymore"` + `"Back to map"`. *Error:* Retry button. *Offline:* Renders cached event data + disables report/edit actions with subtle note.

```text
  ← Back                           ···

  [       Full-width 16:10 Cover       ]

  Lusaka Python Meetup
  Sat, 20 Dec 2026 · 10:00 – 12:30 CAT

  (pin) BongoHive Consult
        Thabo Mbeki Rd, inside EastPark
        Mall business block, 2nd floor

  [     Get directions (Primary)     ]

  [  Mini Map Preview (pin centered)  ]

  About
  Monthly Lightning talks & hands-on
  FastAPI clinic for Lusaka builders...

  (Tech Meetup)  (Workshop)

  Hosted by
  (CH) Chanda Banda                  ›
```

#### S5 — Create Event Step 1: Basics (`/events/new`, Step 1 of 3)
- **Purpose:** Capture *what* and *when* in under 30 seconds.
- **Single primary action:** `"Next: Location"`.
- **Content shown:** Slim progress indicator (`1 of 3 · Basics`), Title input, Short description textarea, Start date/time (CAT), End date/time (defaults to `+2 hours`), Topic tag chips (1–5 from active niche).
- **Moved elsewhere:** Map pin & landmark hint → Step 2. Flyer image & publish → Step 3.
- **States:** Inline validation per field before advancing; draft autosaved in `sessionStorage`. Offline shows notice that publishing requires connection.

```text
  ← Back                    Step 1 of 3
  Event basics

  Event title
  [ Lusaka Design Critique            ]

  Date & time (Lusaka CAT)
  [ Sat, 20 Dec 2026 ]  [ 14:00 ]
  Ends at (defaults +2h)
  [ Sat, 20 Dec 2026 ]  [ 16:00 ]

  Topics (choose 1–5)
  (Design & Art) (Workshop) (Tech)

  Short description
  [ Bring a draft screen or poster... ]

  [       Next: Location (Primary)   ]
```

#### S6 — Create Event Step 2: Place & Landmark (`/events/new`, Step 2 of 3)
- **Purpose:** Capture an accurate pin and human-readable Lusaka directions.
- **Single primary action:** `"Next: Flyer & preview"`.
- **Content shown:** Optional venue quick-search (`"Pick a known place"` over seeded venues), Interactive draggable pin-drop map (center reticle moves smoothly; pan map to place pin precisely), Required **`Landmark hint`** input with realistic helper text.
- **Moved elsewhere:** Basics → Step 1. Flyer upload & publish → Step 3.
- **States:** Validation error if `landmarkHint` is blank/under 3 chars or coordinates fall outside city bounds. Offline keeps pin movable over cached tiles.

```text
  ← Back                    Step 2 of 3
  Where is it?

  [ Search venue, e.g. EastPark...    ]

  ┌ · · · · · Interactive Map · · · · ┐
  │            (center pin)           │
  │   Drag map to place the pin       │
  └ · · · · · · · · · · · · · · · · · ┘

  Landmark hint (required)
  [ Opposite Arcades gate, 2nd floor  ]
  e.g. gate colour, nearby mall, floor

  [    Next: Flyer & preview (Prim.) ]
```

#### S7 — Create Event Step 3: Flyer & Publish (`/events/new`, Step 3 of 3)
- **Purpose:** Add an optional flyer, preview the poster card, and publish.
- **Single primary action:** `"Publish event"`.
- **Content shown:** Optional flyer upload button (shows instant compressed WebP preview & KB estimate, e.g. `"Ready · 164 KB"`), Live **Event Card preview** (defaults to calm Typographic Poster if no flyer chosen), Compact summary row (`Title · Date · Venue`), subtle `"Back to edit"` text link.
- **Moved elsewhere:** Full terms/safety tips live behind a gentle inline link (not walls of text).
- **States:** *Uploading/Publishing:* Spinner inside `"Publish event"` button, inputs locked. *Error:* Preserves draft + clear retry toast. *Offline:* `"You're offline — draft saved. Publish when back online."`

```text
  ← Back                    Step 3 of 3
  Flyer & publish

  Add a flyer (optional)
  [  Tap to choose image · resized   ]
  [  automatically to save data      ]

  Preview
   [ 16:10 Poster Preview / Typo Card ]
   Sat, 20 Dec · 14:00
   Lusaka Design Critique
   Foxdale Court · Next to bookshop

  Public venue · Anyone can find this

  [      Publish event (Primary)     ]
```

#### S8 — Edit / Cancel / Delete Event (`/events/:eventId/edit`)
- **Purpose:** Let an organizer update details or call off their event cleanly.
- **Single primary action:** `"Save changes"`.
- **Content shown:** Pre-filled form fields grouped calmly (Basics, Location & Landmark, Flyer), separate `"Cancel event"` secondary destructive button (triggers confirmation dialog explaining link stays alive with `"Cancelled"` banner), quiet `"Delete permanently"` text action (triggers confirmation dialog).
- **States:** Unauthorized visitor redirected or shown `403` message. *Loading/Error/Offline:* same draft protection as S5–S7.

#### S9 — Auth: Sign In / Sign Up (`/auth`)
- **Purpose:** Passwordless-first sign-in in one calm step with zero friction.
- **Single primary action:** `"Send 6-digit code"` (then `"Verify & continue"`).
- **Content shown:** App title (`Fraunces`), concise 1-line subtitle (`"Sign in to host events or manage your profile."`), Email input, toggle link `"Use password instead"`, Step 2 shows 6-digit code input + optional Display Name (for new users only).
- **Moved elsewhere:** Account settings & deletion → `/settings`.
- **States:** *Loading:* button spinner. *Error:* `"That code didn't match. You have 4 tries left."` / Rate-limit cooldown timer. *Offline:* Clear `"Connect to sign in"` notice.

```text
  ← Back

  Welcome to Pano
  Sign in to host events in Lusaka.

  Email address
  [ chanda@example.com               ]

  [     Send 6-digit code (Primary)  ]

  Use password instead
```

#### S10 — Profile & My Events (`/profile`)
- **Purpose:** Manage your identity and events you've created.
- **Single primary action:** `"Edit profile"` (or `"Sign in"` if visitor).
- **Content shown:** Avatar (`72px`), Display Name, short bio, link to `/settings` (gear icon top-right), `"My events"` list (Upcoming / Past / Cancelled), link to `/admin` visible **only** to `role === 'admin'`.
- **Moved elsewhere:** Theme, blocked list, account deletion → `/settings`. Saved events → added as a second tab in M3.
- **States:** *Empty:* `"You haven't hosted any events yet"` + quiet `"Create an event"` button. *Loading:* Avatar + 2 row skeletons.

#### S11 — Public Organizer Profile (`/users/:userId`)
- **Purpose:** Let attendees inspect who is hosting an event.
- **Single primary action:** View hosted events (becomes `"Follow"` in M3).
- **Content shown:** Avatar, Display Name (+ verified icon in M3), bio, upcoming events list, subtle overflow `···` (Report user / Block user in M2).
- **States:** *404 / Blocked:* Calm `"Profile unavailable"` empty state.

#### S12 — Settings (`/settings`)
- **Purpose:** Quiet control hub for preferences and privacy.
- **Single primary action:** None (settings apply immediately via toggles/list items).
- **Content shown:** Theme selector (`System` / `Light` / `Dark`), Offline cache summary (`"18 events saved · Clear cache"`), Mock-only offline preview toggle (when `VITE_ENABLE_DEV_CONTROLS=true`), Links for Terms & Privacy Policy, Blocked Users (M2), Log out, Destructive `"Delete account"` (M2, opens typed `"DELETE"` modal).

#### S13 — Admin Console (`/admin`, Lazy-loaded, Admin Only)
- **Purpose:** Configure niches & tags without code deploys (M1), and review reports/seed events (M2).
- **Single primary action:** Contextual per active tab (`"Add tag"`, `"Resolve"`, `"Seed event"`).
- **Tabs:** `Tags & Niches` (M1: create/edit/retire tags, enable/disable niche, switch default niche), `Reports` (M2 queue), `Seed Event` (M2 form with `seededSourceNote`).

### 2.2 Later Screens (M2 – M5 Summary)

| Milestone | Screen / Route | Purpose & Key Notes |
| --- | --- | --- |
| **M2** | Report Modal (on S4, S11) | Compact sheet: choose reason (`fake_or_scam`, `unsafe_location`, `spam`, etc.) + optional note + Submit. |
| **M2** | Blocked Users (`/settings/blocked`) | List blocked accounts with `"Unblock"` list actions. |
| **M2** | Delete Account Modal (on S12) | Explains anonymization & session revocation; requires typing `DELETE`. |
| **M3** | Saved Events tab (on `/profile`) | Personal bookmarked events list (`FR-DIS-4`). |
| **M3** | Notifications Feed (`/notifications`) | Alerts for followed organizers and fulfilled wishes (`FR-NOT-1`). |
| **M3** | Admin Venues Merge tab (on `/admin`) | Fix coordinates & merge duplicate venues (`FR-VEN-3`). |
| **M4** | Wishes Map & List (`/wishes`) | Browse area wishes ranked by supporters; dashed terracotta area rings (`FR-WSH-3`, `FR-WSH-7`). |
| **M4** | Create Wish (`/wishes/new`) | Short form: approx area pin (snapped ~110 m), radius, 1–3 tags, 280-char description. |
| **M5** | Private Event RSVP Manager | Owner view inside `/events/:id/rsvps` to approve/decline access (`FR-EVT-7`). |

---

## 3. User Flows (Mermaid Diagrams)

### 3.1 Discover & Open an Event
```mermaid
flowchart LR
  A["Open / (Explore)"] --> B["Load niche config & Lusaka map"]
  B --> C{"Find event"}
  C -->|"Pan / Zoom"| D["400 ms debounce -> fetch bbox"]
  C -->|"Tap Filter Icon"| E["Filter Sheet -> Show X events"]
  C -->|"Search bar"| F["Search title / venue / landmark"]
  C -->|"Tap Pin"| G["Highlight pin (Terracotta) & scroll card"]
  D --> G
  E --> G
  F --> G
  G --> H["Tap Event Card"]
  H --> I["Event Detail (/events/:id)"]
```

### 3.2 Get Directions
```mermaid
flowchart LR
  A["Event Detail (/events/:id)"] --> B{"Event public or approved RSVP?"}
  B -->|"Yes"| C["Tap 'Get directions' (Primary)"]
  C --> D["Open Google Maps deep-link with lat,lng"]
  C -.->|"M3 alternative link"| E["Open Waze or geo: handler"]
  B -->|"No (private, M5)"| F["Show approximate area only & 'Request access'"]
```

### 3.3 Create an Event (Short 3-Step Flow)
```mermaid
flowchart TD
  A["Tap + Create"] --> B{"Signed in?"}
  B -->|"No"| C["Save returnTo=/events/new -> /auth"]
  C --> D["Email OTP / Password verify"]
  D --> E["Step 1: Basics & Niche Tags"]
  B -->|"Yes"| E
  E --> F["Step 2: Pin Drop / Venue + Landmark Hint"]
  F --> G["Step 3: Optional Flyer (Canvas WebP) & Preview"]
  G --> H["Tap 'Publish event'"]
  H --> I["Upload WebP (if any) -> POST /events"]
  I --> J["Redirect /events/:id + Confirmation Toast"]
```

### 3.4 Report an Event (M2)
```mermaid
flowchart LR
  A["Event Detail (/events/:id)"] --> B["Tap overflow menu ···"]
  B --> C["Tap 'Report event'"]
  C --> D{"Signed in?"}
  D -->|"No"| E["Prompt sign in (/auth)"]
  D -->|"Yes"| F["Report Modal: pick reason + optional note"]
  F --> G["POST /reports"]
  G --> H{"3+ distinct reports in 24h?"}
  H -->|"Yes (unverified author)"| I["Auto-quarantine & flag admin queue"]
  H -->|"No"| J["Show calm toast 'Thanks, we will review this within 24 hours'"]
  I --> J
```

### 3.5 Sign Up and Log In
```mermaid
flowchart TD
  A["Open /auth"] --> B{"Method"}
  B -->|"Email OTP (Default)"| C["Enter email -> Send 6-digit code"]
  C --> D["Enter 6-digit code"]
  D --> E{"New user?"}
  E -->|"Yes"| F["Ask short Display Name"]
  E -->|"No"| G["Create session cookie"]
  F --> G
  B -->|"Password"| H["Enter email + password (+ name if signup)"]
  H --> G
  G --> I["Redirect to returnTo (or /profile)"]
```

### 3.6 Wish Flows for Later (M4)
```mermaid
flowchart TD
  A["Wishes Tab (/wishes)"] --> B{"User goal"}
  B -->|"Request event"| C["Post Wish: approx pin (~110m), radius, tags, note"]
  C --> D["Check nearby matching wishes to avoid duplicates"]
  D --> E["Publish open wish (30-day rolling TTL)"]
  B -->|"Signal demand"| F["Tap 'Back this wish'"]
  F --> G["supporter_count +1 & extend expires_at (max 90d)"]
  B -->|"Organizer hosts"| H["Tap 'Host this event' on high-demand wish"]
  H --> I["Pre-fill Create Event Wizard (exact venue + time + landmark)"]
  I --> J["POST /wishes/:id/fulfil (atomic transaction)"]
  J --> K["Wish marked Fulfilled + Notify creator & all backers"]
```

---

## 4. Map & List Behavior

### 4.1 Bottom-Sheet Snap Points (Mobile)
- **Peek (`18%` viewport height):** Shows drag handle, event count summary (`"8 events nearby"`), and top edge of the first card/selected preview. Leaves `~82%` of the screen to explore Lusaka freely.
- **Half (`48%` viewport height — default on initial load):** Balances live map pins above with 1–2 readable poster-forward cards below. Calls MapLibre `setPadding({ bottom: sheetHeightPx })` so active pin recentering lands visually in the *upper half* of the screen—never hidden behind the sheet!
- **Expanded (`92%` viewport height):** Full scrollable single-column card feed when browsing intensely. Top floating search/filter pill stays accessible above.
- **Drag behavior:** Dragging follows pointer/touch smoothly (`transition: none`); releasing snaps based on velocity + threshold with `--ease-spring` (`340ms`). Accessible handle button lets keyboard/TalkBack users cycle `Peek → Half → Expanded`.

### 4.2 Pin ↔ Card Selection Sync
- **Map move → List:** Map `moveend` fires a **400 ms debounced** `listEvents({ bbox, ...filters })`. Previous pins stay softly visible (`70%` opacity) while loading so the map never flashes empty.
- **Tap Card (or hover on desktop) → Map:** Highlights matching pin in **Laterite Terracotta** (`#A8523B` light / `#DFA08E` dark), scales `1.22×`, raises z-index, and gently `easeTo`s **only** if the pin sits outside the visible unoccluded map frame.
- **Tap Pin → Sheet:** Highlights pin in Terracotta, stays at `Half` (or if `Peek`, gently raises to compact selected-card preview), and smoothly scrolls the matching card to the top of the sheet.
- **Deselect:** Tapping empty map space clears `activeEventId` and returns pin to Eucalyptus.

### 4.3 Filter Behavior
- **Never** render a permanent horizontal row of filter chips across the top of the map.
- Only one compact floating pill (`Search` + `Filter` sliders button) sits on top. Active filters show as a small numeric count badge (`2`) inside the filter button, plus a subtle summary text inside the bottom sheet header (`"8 events · This weekend · Reset"`).
- All tag, date, and radius controls live inside the **Filter Sheet (`S2`)**, showing a live preview count (`"Show 6 events"`) before applying or instant apply on tap.

### 4.4 Zoom & Clustering Thresholds
- **Zoom `< 13.0` (City overview):** MapLibre native GeoJSON clustering (`clusterRadius: 48`). Clusters show crisp Eucalyptus circular badges with `tabular-nums` count. Tapping a cluster eases smoothly to `getClusterExpansionZoom()` (capped at `16.5`).
- **Zoom `13.0 – 14.9` (Neighborhood level):** Individual event pins appear with white/dark halo rings.
- **Zoom `>= 15.0` (Street / landmark level):** Collision-safe single-line event titles appear beside pins (max 18 chars truncated).

---

## 5. Rules for What Must Live on Its Own Page

| Feature | Where It Lives | Why |
| --- | --- | --- |
| **Event Detail** | `/events/:eventId` | Shareable URL, poster-forward space, landmark hint & directions deserve zero map distraction. |
| **Create / Edit Event** | `/events/new` (3 steps), `/events/:id/edit` | Keeps organizer publishing under 2 minutes without an intimidating scrolling form or modal clipping behind Android keyboards. |
| **Profile** | `/profile` & `/users/:id` | Separates personal management and event history from browsing. |
| **Filters** | Dedicated Filter Sheet (`S2`) | Keeps the Lusaka map calm, uncluttered, and full-screen on mobile. |
| **Wishes (M4)** | `/wishes` & `/wishes/new` | Prevents confusing unconfirmed *requests* with confirmed *events* on first launch. |
| **Settings** | `/settings` | Keeps theme, privacy, blocks, offline cache, and destructive account deletion calmly tucked away. |

---

## 6. Microcopy Guidelines

**Tone:** Plain, warm, neighborly English. Short sentences. Zero corporate jargon, zero hype (`"epic"`, `"lit"`, `"don't miss!"`), zero guilt. Always localize guidance naturally to Lusaka.

| Context | Good (Use This) | Avoid |
| --- | --- | --- |
| **Primary CTAs** | `"Get directions"`, `"Publish event"`, `"Show 6 events"`, `"Send 6-digit code"` | `"Let's go!"`, `"Submit"`, `"Explore now"`, `"Continue to proceed"` |
| **Landmark Hint Field** | Label: `"Landmark hint"` · Placeholder: `"Opposite Manda Hill gate, 2nd floor"` · Helper: `"Street numbers can be hard to find — mention a gate, shop, or nearby landmark."` | `"Street address line 2 (optional)"`, `"Enter precise geo address"` |
| **Empty Map Area** | `"No events in this area yet. Try zooming out or checking another weekend."` | `"Oops! Nothing here 😢"` |
| **Empty Search Results** | `"We couldn't find anything matching 'Chilanga'. Try a neighborhood or venue name."` | `"0 records returned for query"` |
| **Location Denied** | `"Location is turned off. Search a neighborhood like Kabulonga or drag the map."` | `"Error 1: PERMISSION_DENIED"` |
| **Offline Banner** | `"You're offline — showing events saved 12 min ago."` | `"Network connection lost! ERR_INTERNET_DISCONNECTED"` |
| **Cancelled Event** | `"Cancelled by host — keep checking the map for other gatherings nearby."` | `"Status: CANCELLED"` |
| **Validation Error** | `"Add a quick landmark hint so guests can find the entrance."` | `"Field landmarkHint failed minLength(3)"` |
| **Rate Limit** | `"You've reached today's posting limit. Try again tomorrow."` | `"429 Too Many Requests"` |
| **Report Submitted** | `"Thanks for letting us know. We'll review this within 24 hours."` | `"Report ticket #9821 persisted"` |

---

## 7. Accessibility & Performance Requirements

### 7.1 Accessibility
- **Touch targets:** Minimum **`48 × 48 px`** tap zone on every interactive control (buttons, pins, sheet handle, nav tabs, list rows, icon buttons).
- **Contrast:** Every text pairing verified **`>= 4.5:1`** (WCAG AA) in both Light and Dark modes (see [design-system.md](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-system.md) §1). Non-text pins achieve `>= 4.65:1` against basemap land.
- **Keyboard & screen reader support:**
  - Map pins exposed via accessible DOM/list mirror inside the bottom sheet (and `aria-label` on marker buttons with title + venue + time) so screen readers never trap users in WebGL `<canvas>`.
  - Bottom sheet handle uses `role="button"` + `aria-expanded` cycling snap points via `Enter`/`Space`.
  - Focus traps inside modals/sheets with `Esc` close; visible `2px` `--color-border-focus` ring on keyboard navigation (`:focus-visible`).
- **Reduced motion:** Honors `prefers-reduced-motion: reduce` (collapses CSS transitions to `0.01ms`, disables skeleton pulse, switches MapLibre `easeTo` to instant `jumpTo`).

### 7.2 Performance Budgets (Mid-Range Android, Lusaka 3G/4G)

| Metric | Target Budget | How Enforced |
| --- | --- | --- |
| **First Meaningful Paint** | **`< 3.0 s`** (throttled 3G/4G) | Lean Vite SPA shell, `font-display: swap`, lazy MapLibre & route chunks, preconnect to R2 CDN. |
| **Initial JS Shell Payload** | **`<= 90 KB` gzipped** (before lazy MapLibre chunk) | Route-level `React.lazy`, no moment.js/lodash/UI bloat, Lucide tree-shaken imports. |
| **Nearby-Event API Latency** | **`< 500 ms`** at `50,000` events | PostGIS `GIST` index + partial upcoming index, `pytest` benchmark in CI. |
| **Event Card Thumbnail** | **`<= 45 KB`** (`480w` WebP q72) | Server-side Pillow resize + `loading="lazy"` + fixed `aspect-ratio: 16/10` (`CLS = 0`). |
| **Event Detail Cover Image** | **`<= 180 KB`** (`1200w` WebP q78) | Client pre-compression + server Pillow WebP encoding + immutable CDN cache. |
| **Map Archive (`lusaka.pmtiles`)** | **`~8–14 MB` total** (loaded strictly by byte-range!) | Never pre-download full archive; Workbox LRU caps cached tiles at **`15 MB`**. |
| **Offline Image Cache** | **Max `120` thumbnails, 7-day TTL** | Prevents storage exhaustion on entry/mid-range Android devices. |


---

## Revision Log — v1.1 (Updated After Stage 1 AI Studio Review)

Supersedes earlier poster-list and text-label navbar specs above:
- **Navigation bar (mobile AND desktop):** Icons-only (`Explore`, `Create`, `Profile`, `Theme Toggle`), using locally bundled **Basil Icons** (`@iconify/react` + `@iconify-json/basil`). Labels appear via hover/focus/long-press tooltips (`aria-label` required).
- **Event list (S1 mobile sheet & desktop side pane):** Flat, full-width rows separated only by a `1px` bottom divider (`--color-border-divider`). No card boxes, thumbnails, tags, or landmark essays in the list. Line 1: title. Line 2: `15px` location icon + venue/area on left, `15px` clock icon + time (`tabular-nums`) on right.
- **Map pin click → Square preview → Edge-to-edge pane detail:** Tapping a map pin opens a compact **square** floating preview card (`aspect-ratio: 1/1`, `~176–200px`) on the map. Tapping that square card (or a list row) fills the expanded bottom sheet (mobile) / left side pane (desktop) cleanly edge-to-edge with full event details (no nested card box) and a `← Back to list` header.
- **Bottom-sheet scroll mechanics:** Drag gestures bind strictly to the handle/header bar; the scrollable body uses `flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; touch-action: pan-y;`.
