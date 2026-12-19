# Master Prompt for Google AI Studio (Build Mode)

Copy and paste **this entire file** into Google AI Studio as your first prompt. It is completely self-contained—do not leave anything out.

---

## 1. Product Summary & Launch Niche Configuration

You are building **Pano** (working codename, configurable via `VITE_APP_NAME`), a calm, mobile-first progressive web app (PWA) for discovering and hosting local events on a map in **Lusaka, Zambia** (`center: lat -15.4167, lng 28.2833`, timezone `Africa/Lusaka` UTC+02:00, default zoom `12.2`).

Because street addresses in Lusaka are unreliable, every event pairs a **map pin** with a required human-readable **landmark hint** (for example, *"Opposite Manda Hill pedestrian bridge, ground floor atrium"*). Directions are always a deep-link into an external maps app (Google Maps, Waze, or `geo:` URI)—never build turn-by-turn navigation.

**Out of scope (do NOT build):** ticketing, payments, in-app messaging/chat, communities, interest matching, or turn-by-turn routing.

**Data-driven launch niche (never hardcode niche strings in business logic—read from config/mock DB):**

```json
{
  "activeNiche": {
    "slug": "lusaka-makers-tech",
    "name": "Tech, Creative & Builders",
    "cityName": "Lusaka",
    "defaultTimezone": "Africa/Lusaka",
    "heroCopy": "Discover tech meetups, workshops, and creative sessions happening across Lusaka.",
    "emptyStateCopy": "No gatherings in this area yet. Try zooming out or checking this weekend.",
    "defaultCenter": { "lat": -15.4167, "lng": 28.2833 },
    "defaultZoom": 12.2,
    "defaultFilterConfig": { "datePreset": "upcoming", "radiusKm": 15, "defaultTagSlugs": ["tech-meetup", "workshop", "design-art"] },
    "wishesEnabled": false,
    "isDefault": true,
    "isEnabled": true
  },
  "disabledExampleNiche": {
    "slug": "lusaka-weekend-markets",
    "name": "Markets, Food & Outdoors",
    "isEnabled": false,
    "tags": ["Farmers Market", "Food Pop-up", "Live Vinyl", "Family Outdoors"]
  },
  "launchTags": [
    { "name": "Tech Meetup", "slug": "tech-meetup" },
    { "name": "Workshop", "slug": "workshop" },
    { "name": "Design & Art", "slug": "design-art" },
    { "name": "Founders & Pitch", "slug": "founders-pitch" },
    { "name": "Coworking Session", "slug": "coworking-session" },
    { "name": "Book & Film Club", "slug": "book-film-club" },
    { "name": "Acoustic & Poetry", "slug": "acoustic-poetry" },
    { "name": "Community Run", "slug": "community-run" }
  ]
}
```

### Realistic Lusaka Seed Data (Use Authentic Names—Zero Lorem Ipsum)
Seed `src/api/mocks/seedLusaka.ts` with these 12 Lusaka neighborhoods (`areas`), 10 venues (`venues`), and at least **10 upcoming events** (plus 1 cancelled event and 1 past event so `FR-EVT-8` hiding works) distributed naturally across the city:
- **Areas:** Kabulonga (`-15.4242, 28.3428`), Woodlands (`-15.4494, 28.3389`), Longacres (`-15.4209, 28.3082`), Rhodes Park (`-15.4052, 28.3036`), Roma (`-15.3672, 28.3168`), Mass Media (`-15.3941, 28.3198`), Olympia (`-15.3821, 28.2995`), Northmead (`-15.4008, 28.2921`), CBD (`-15.4166, 28.2825`), Showgrounds (`-15.3996, 28.3125`), Ibex Hill (`-15.4227, 28.3688`), UNZA / Great East (`-15.3919, 28.3324`).
- **Venues:**
  1. BongoHive Consult (`-15.3955, 28.3212`) — *"Thabo Mbeki Rd, inside EastPark Mall business block, second floor"*
  2. EastPark Mall Piazza (`-15.3961, 28.3227`) — *"Central open courtyard facing the coffee strip, Great East Rd"*
  3. Alliance Française de Lusaka (`-15.4234, 28.3087`) — *"17 Alick Nkhata Rd, opposite Ministry of Justice annex gate"*
  4. Foxdale Court Courtyard (`-15.3636, 28.3149`) — *"Zambezi Rd, ground-level courtyard next to the bookshop"*
  5. Manda Hill Centre (`-15.3905, 28.3075`) — *"Main atrium near the Great East Rd pedestrian bridge entrance"*
  6. Levy Junction Atrium (`-15.4086, 28.2827`) — *"Corner of Church Rd & Kabelenga Rd, ground floor plaza"*
  7. Arcades Shopping Centre (`-15.3966, 28.3279`) — *"Great East Rd, outdoor walkway beside the craft stalls"*
  8. Mulungushi Conference Centre (`-15.3971, 28.3112`) — *"Kenneth Kaunda wing, off Great East Rd next to the main roundabout"*
  9. Kabulonga Centro Plaza (`-15.4264, 28.3441`) — *"Kabulonga Rd, upstairs terrace behind the main car park"*
  10. UNZA Confucius Courtyard (`-15.3902, 28.3315`) — *"Great East Campus, 100 m east of the main library steps"*
- **Demo Events (examples):** *Lusaka Python & FastAPI Clinic*, *Mobile UI Design Critique*, *Founders Open Pitch Evening*, *Roma Sunday Book & Zine Exchange*, *Longacres Acoustic & Poetry Circle*, *Saturday 5K Builders Run*, *Deep Work Coworking Morning*, *Film Screening: Southern African Shorts*, *Open Source Hack Night*, *Civic Data & Mapping Workshop*. Use realistic Zambian names (Chanda Banda, Mutale Mwamba, Thandiwe Phiri, Kelvin Lungu, Bupe Mulenga, Kondwani Tembo). Keep at least half of the events with **Typographic Poster fallbacks** (clean pastel canvas + `Fraunces` title) and avoid broken external image URLs.

---

## 2. Prototype Tech Stack

This prototype will later be pushed to GitHub, cloned locally, and wired directly to a Python FastAPI + PostgreSQL/PostGIS backend **without moving frontend files or rewriting components**.

- **React + Vite + TypeScript** at repository root (`package.json`, `vite.config.ts`, `index.html`, `src/`).
- **Routing:** `react-router-dom`
- **Server/API state:** `@tanstack/react-query`
- **Maps:** `maplibre-gl` + `pmtiles`
  - **Basemap rule:** Zero paid map API keys (never Mapbox, Google Maps JS, or MapTiler). When `VITE_PMTILES_URL` is configured, register `pmtiles` protocol (`pmtiles://${url}`). When `VITE_PMTILES_URL` is blank (prototype preview), fall back seamlessly to key-free **OpenFreeMap** vector tiles (`https://tiles.openfreemap.org/styles/positron`), restyled dynamically with our light/dark cartography color tokens so Lusaka streets render cleanly immediately.
- **Icons:** `lucide-react` **only** (`strokeWidth={1.75}`, round caps/joins, sizes `16`, `20`, `24`).
- **Styling:** `src/styles/design-tokens.css` custom properties pasted verbatim below (if Tailwind is present, map it to CSS variables and never hardcode raw hex values in components).

---

## 3. Enforced Frontend Architecture & `src/api/` Layer

### 3.1 Required Folder Structure
```text
src/
├── config/env.ts              # Typed wrapper over import.meta.env
├── styles/design-tokens.css   # Verbatim tokens below
├── styles/global.css          # Base reset, Google Fonts binding, focus rings
├── api/                       # ONLY place allowed to fetch or mock data
│   ├── types.ts               # camelCase DTOs with explicit { lat, lng } objects
│   ├── client.ts              # apiRequest() + isMockMode()
│   ├── config.ts              # Config, tags, areas
│   ├── auth.ts                # OTP, password login/register, logout
│   ├── users.ts               # /me, /users/:id, saved events
│   ├── media.ts               # uploadMedia (client Canvas resize preview in mock mode)
│   ├── events.ts              # Events CRUD + cancel + delete
│   ├── venues.ts              # Venue search
│   ├── safety.ts              # Reports & blocks
│   ├── admin.ts               # Niches, tags, reports queue, seed event
│   ├── index.ts               # Barrel export
│   └── mocks/                 # seedLusaka.ts, mockStore.ts (localStorage), handlers.ts
├── state/
│   ├── ExploreContext.tsx     # bbox, activeEventId, sheetSnap (peek|half|expanded)
│   └── AuthContext.tsx        # currentUser, returnTo redirect intent
├── lib/
│   ├── mapStyle.ts            # PMTiles + OpenFreeMap pastel style builder
│   ├── directions.ts          # Google Maps, Waze, geo: URL builders
│   ├── imageCompress.ts       # Canvas resize to max 1400 px WebP q=0.80
│   └── formatDate.ts          # Format ISO UTC in Africa/Lusaka
├── components/                # ui/, map/, event/, sheet/, filter/, layout/, safety/
└── pages/                     # One purpose per route
```

### 3.2 Strict Data-Access Rules
- Components and pages **must never** call `fetch()`, import from `src/api/mocks/*`, or define inline seed arrays.
- Every API function checks `if (isMockMode()) return mockHandlers.<fn>(...)` before calling `apiRequest(...)`.
- Coordinates in DTOs are always `{ lat: number, lng: number }` (never raw tuples). MapLibre `[lng, lat]` conversion happens strictly inside map components.
- `mockStore.ts` simulates `~200 ms` latency (so loading skeletons are real), persists mutations to `localStorage` (`pano_mock_db_v1`), filters by `bbox`, `tagSlugs`, `datePreset` (`today` | `this_weekend` | `upcoming` | `custom` in `Africa/Lusaka`), `radiusKm`, hides past events (`endsAt < now()`) by default, searches `title`/`tags`/`venueName`/`landmarkHint`, filters out blocked users, and accepts Email OTP code **`123456`**.

### 3.3 Inline Endpoint Function Table (Implement 1-to-1 in `src/api/`)

| Method & Path | `src/api/` Function | Milestone | Notes |
| --- | --- | --- | --- |
| `GET /api/v1/config?niche=` | `getAppConfig(niche?)` | M1 | Active niche, enabled niches, tags |
| `GET /api/v1/tags?niche=&includeInactive=` | `listTags(nicheSlug?, includeInactive?)` | M1 | Active tags by niche |
| `GET /api/v1/areas?q=` | `searchAreas(query?)` | M1 | Lusaka neighborhood search |
| `POST /api/v1/auth/otp/request` | `requestEmailOtp({ email })` | M1 | Mock sends code `123456` |
| `POST /api/v1/auth/otp/verify` | `verifyEmailOtp({ email, code, displayName? })` | M1 | Returns `{ user, isNewUser }` |
| `POST /api/v1/auth/register` | `registerWithPassword({ email, password, displayName })` | M1 | Returns `{ user }` |
| `POST /api/v1/auth/login` | `loginWithPassword({ email, password })` | M1 | Returns `{ user }` |
| `POST /api/v1/auth/logout` | `logout()` | M1 | Clears session |
| `GET /api/v1/me` | `getCurrentUser()` | M1 | Returns `UserProfile` or null/401 |
| `PATCH /api/v1/me` | `updateCurrentUser(payload)` | M1 | Name, bio, avatar, themePreference |
| `DELETE /api/v1/me` | `deleteAccount({ confirmText: "DELETE" })` | M2 | Anonymize & clear |
| `GET /api/v1/users/{userId}` | `getUserProfile(userId)` | M1 | Public profile |
| `POST /api/v1/uploads/media` | `uploadMedia(file, purpose)` | M1 | Compresses via Canvas & returns preview data URL in mock mode |
| `GET /api/v1/events` | `listEvents(params)` | M1 | `bbox`, `lat`, `lng`, `radiusKm`, `niche`, `tagSlugs`, `datePreset`, `startsAfter`, `endsBefore`, `q`, `includePast`, `organizerId`, `cursor`, `limit` |
| `GET /api/v1/events/{eventId}` | `getEvent(eventId)` | M1 | Full `EventDetail` |
| `POST /api/v1/events` | `createEvent(payload)` | M1 | Returns `201 EventDetail` |
| `PATCH /api/v1/events/{eventId}` | `updateEvent(eventId, payload)` | M1 | Owner/admin only |
| `POST /api/v1/events/{eventId}/cancel` | `cancelEvent(eventId, { reason? })` | M1 | Status -> `cancelled`, link stays alive |
| `DELETE /api/v1/events/{eventId}` | `deleteEvent(eventId)` | M1 | Soft-delete -> 404 |
| `GET /api/v1/venues?q=&lat=&lng=&limit=` | `searchVenues(params)` | M1 | Seeded venue lookup |
| `POST /api/v1/reports` | `submitReport({ targetType, targetId, reason, details? })` | M2 | Opens in admin queue |
| `PUT /api/v1/blocks/{userId}` | `blockUser(userId)` | M2 | Mutual filter in mock list |
| `DELETE /api/v1/blocks/{userId}` | `unblockUser(userId)` | M2 | Removes block |
| `GET /api/v1/me/blocks` | `listBlockedUsers()` | M2 | Lists blocked accounts |
| `POST /api/v1/admin/niches` | `adminCreateNiche(payload)` | M1 | Admin only |
| `PATCH /api/v1/admin/niches/{nicheId}` | `adminUpdateNiche(nicheId, payload)` | M1 | Toggle enabled/default |
| `POST /api/v1/admin/tags` | `adminCreateTag(payload)` | M1 | Admin only |
| `PATCH /api/v1/admin/tags/{tagId}` | `adminUpdateTag(tagId, payload)` | M1 | Edit/retire tag |
| `GET /api/v1/admin/reports` | `adminListReports(status?)` | M2 | Report queue |
| `POST /api/v1/admin/reports/{reportId}/resolve` | `adminResolveReport(reportId, { action, note? })` | M2 | Dismiss/remove/restore/suspend |
| `POST /api/v1/admin/events` | `adminSeedEvent(payload)` | M2 | Marked `source: "admin_seeded"` |

### 3.4 Environment Variables Rule (`.env.example`)
Provide a `.env.example` file reading ONLY `VITE_*` variables:
`VITE_APP_NAME=Pano`, `VITE_USE_MOCK_API=true`, `VITE_API_BASE_URL=http://localhost:8000/api/v1`, `VITE_PMTILES_URL=`, `VITE_DEFAULT_NICHE_SLUG=lusaka-makers-tech`, `VITE_MAP_DEFAULT_LAT=-15.4167`, `VITE_MAP_DEFAULT_LNG=28.2833`, `VITE_MAP_DEFAULT_ZOOM=12.2`, `VITE_ENABLE_DEV_CONTROLS=true`.

---

## 4. Complete Design System (MANDATORY — Follow Verbatim)

**Mood:** Calm, warm, friendly, editorial — *Warm Chalk, Savanna Eucalyptus & Laterite Terracotta*.

### 4.1 Google Fonts (`index.html`)
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet" />
```
- **Headings / Display / Event Detail Hero / Typographic Posters:** `Fraunces` (`font-variation-settings: "SOFT" 50, "WONK" 0`)
- **Body / Controls / Timestamps / Map UI:** `DM Sans` (`font-variant-numeric: tabular-nums` on times, dates, distances, and counts)
- **Icons:** `lucide-react`, stroke weight `1.75px`, sizes `16px` / `20px` / `24px` only.

### 4.2 Design Tokens (`src/styles/design-tokens.css` — Paste Verbatim)
```css
:root,
[data-theme="light"] {
  color-scheme: light;

  /* Neutrals (Light: Warm Chalk & Paper) */
  --color-bg-canvas: #F7F5F0;
  --color-bg-surface: #FFFFFF;
  --color-bg-elevated: #FFFFFF;
  --color-bg-subtle: #EFECE6;
  --color-bg-muted: #E6E1D8;
  --color-bg-scrim: rgba(31, 35, 33, 0.36);

  /* Text (WCAG AA >= 4.5:1 verified) */
  --color-text-primary: #1F2321;
  --color-text-secondary: #525854;
  --color-text-muted: #666D68;
  --color-text-inverse: #FAF9F6;

  /* Borders (Inputs, focus, and list dividers ONLY — never cards) */
  --color-border-input: #CFC9BE;
  --color-border-divider: #E6E1D8;
  --color-border-focus: #3B6255;

  /* Primary: Savanna Eucalyptus */
  --color-primary: #3B6255;
  --color-primary-hover: #2F5045;
  --color-on-primary: #FAF9F6;
  --color-primary-subtle: #E3EDE8;
  --color-primary-text: #2C4C41;

  /* Accent: Laterite Terracotta (Active pins & Wishes ONLY) */
  --color-accent: #A8523B;
  --color-accent-hover: #8F432E;
  --color-on-accent: #FAF9F6;
  --color-accent-subtle: #F5E6E0;
  --color-accent-text: #7D3A27;

  /* Semantic */
  --color-success-bg: #E2F0E8;
  --color-success-text: #285943;
  --color-warning-bg: #F6ECDA;
  --color-warning-text: #734E17;
  --color-error-bg: #F6E4E4;
  --color-error-text: #8C3333;
  --color-info-bg: #E3ECF2;
  --color-info-text: #33536B;

  /* Basemap Cartography */
  --map-land: #F2EFE9;
  --map-road-major: #FFFFFF;
  --map-road-minor: #E5DFD5;
  --map-park: #E4ECE5;
  --map-water: #D9E6EC;
  --map-building: #EAE5DC;
  --map-label: #525854;
  --map-pin-default: #3B6255;
  --map-pin-active: #A8523B;
  --map-pin-halo: #FFFFFF;
  --map-wish-fill: rgba(168, 82, 59, 0.16);
  --map-wish-stroke: #A8523B;

  /* Elevation */
  --shadow-none: none;
  --shadow-sm: 0 1px 2px rgba(31, 35, 33, 0.05), 0 1px 3px rgba(31, 35, 33, 0.04);
  --shadow-md: 0 4px 12px rgba(31, 35, 33, 0.07), 0 1px 3px rgba(31, 35, 33, 0.04);
  --shadow-lg: 0 10px 28px rgba(31, 35, 33, 0.10), 0 2px 6px rgba(31, 35, 33, 0.05);
  --shadow-sheet: 0 -6px 24px rgba(31, 35, 33, 0.08);
  --shadow-pin: 0 2px 8px rgba(31, 35, 33, 0.18);

  /* Typography */
  --font-display: 'Fraunces', Georgia, 'Times New Roman', serif;
  --font-body: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --text-display-size: 1.75rem;
  --text-display-lh: 1.18;
  --text-display-ls: -0.02em;
  --text-h1-size: 1.5rem;
  --text-h1-lh: 1.22;
  --text-h1-ls: -0.015em;
  --text-h2-size: 1.25rem;
  --text-h2-lh: 1.28;
  --text-h2-ls: -0.01em;
  --text-h3-size: 1.0625rem;
  --text-h3-lh: 1.32;
  --text-h3-ls: -0.005em;
  --text-body-size: 0.9375rem;
  --text-body-lh: 1.5;
  --text-body-ls: 0em;
  --text-body-sm-size: 0.875rem;
  --text-body-sm-lh: 1.45;
  --text-body-sm-ls: 0em;
  --text-caption-size: 0.75rem;
  --text-caption-lh: 1.35;
  --text-caption-ls: 0.01em;
  --text-label-size: 0.8125rem;
  --text-label-lh: 1.25;
  --text-label-ls: 0.01em;
  --weight-regular: 400;
  --weight-medium: 500;
  --weight-semibold: 600;

  /* Spacing (4/8 base) */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.25rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
  --space-10: 2.5rem;
  --space-12: 3rem;
  --space-16: 4rem;

  /* Radius */
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 24px;
  --radius-pill: 9999px;

  /* Layout & Touch */
  --touch-target-min: 48px;
  --nav-bottom-height: 64px;
  --desktop-pane-width: 400px;

  /* Motion */
  --duration-fast: 120ms;
  --duration-base: 220ms;
  --duration-slow: 340ms;
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-decelerate: cubic-bezier(0, 0, 0.2, 1);
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);

  /* Z-Index */
  --z-map: 0;
  --z-map-controls: 10;
  --z-sheet: 20;
  --z-nav: 30;
  --z-banner: 40;
  --z-modal: 50;
  --z-toast: 60;
}

@media (min-width: 900px) {
  :root,
  [data-theme="light"],
  [data-theme="dark"] {
    --text-display-size: 2.125rem;
    --text-h1-size: 1.75rem;
    --text-h2-size: 1.375rem;
    --text-h3-size: 1.125rem;
    --text-body-size: 1rem;
  }
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --color-bg-canvas: #161918;
    --color-bg-surface: #1F2321;
    --color-bg-elevated: #282D2A;
    --color-bg-subtle: #282D2A;
    --color-bg-muted: #323834;
    --color-bg-scrim: rgba(12, 14, 13, 0.62);
    --color-text-primary: #ECEAE4;
    --color-text-secondary: #B0B5B1;
    --color-text-muted: #949A96;
    --color-text-inverse: #14221D;
    --color-border-input: #3D4440;
    --color-border-divider: #2C322E;
    --color-border-focus: #8DB8A8;
    --color-primary: #8DB8A8;
    --color-primary-hover: #A3C9BB;
    --color-on-primary: #14221D;
    --color-primary-subtle: #22332D;
    --color-primary-text: #A3C9BB;
    --color-accent: #DFA08E;
    --color-accent-hover: #E8B4A5;
    --color-on-accent: #24130E;
    --color-accent-subtle: #36231E;
    --color-accent-text: #E8B4A5;
    --color-success-bg: #1F3329;
    --color-success-text: #9ED1B7;
    --color-warning-bg: #332A1B;
    --color-warning-text: #E5C58E;
    --color-error-bg: #362121;
    --color-error-text: #E8A8A8;
    --color-info-bg: #1F2C36;
    --color-info-text: #A6C5DC;
    --map-land: #1B1F1D;
    --map-road-major: #313834;
    --map-road-minor: #262C29;
    --map-park: #1E2823;
    --map-water: #1B262E;
    --map-building: #222724;
    --map-label: #949A96;
    --map-pin-default: #8DB8A8;
    --map-pin-active: #DFA08E;
    --map-pin-halo: #1F2321;
    --map-wish-fill: rgba(223, 160, 142, 0.16);
    --map-wish-stroke: #DFA08E;
    --shadow-none: none;
    --shadow-sm: none;
    --shadow-md: 0 4px 16px rgba(0, 0, 0, 0.24);
    --shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.34);
    --shadow-sheet: 0 -6px 24px rgba(0, 0, 0, 0.28);
    --shadow-pin: 0 2px 10px rgba(0, 0, 0, 0.38);
  }
}

[data-theme="dark"] {
  color-scheme: dark;
  --color-bg-canvas: #161918;
  --color-bg-surface: #1F2321;
  --color-bg-elevated: #282D2A;
  --color-bg-subtle: #282D2A;
  --color-bg-muted: #323834;
  --color-bg-scrim: rgba(12, 14, 13, 0.62);
  --color-text-primary: #ECEAE4;
  --color-text-secondary: #B0B5B1;
  --color-text-muted: #949A96;
  --color-text-inverse: #14221D;
  --color-border-input: #3D4440;
  --color-border-divider: #2C322E;
  --color-border-focus: #8DB8A8;
  --color-primary: #8DB8A8;
  --color-primary-hover: #A3C9BB;
  --color-on-primary: #14221D;
  --color-primary-subtle: #22332D;
  --color-primary-text: #A3C9BB;
  --color-accent: #DFA08E;
  --color-accent-hover: #E8B4A5;
  --color-on-accent: #24130E;
  --color-accent-subtle: #36231E;
  --color-accent-text: #E8B4A5;
  --color-success-bg: #1F3329;
  --color-success-text: #9ED1B7;
  --color-warning-bg: #332A1B;
  --color-warning-text: #E5C58E;
  --color-error-bg: #362121;
  --color-error-text: #E8A8A8;
  --color-info-bg: #1F2C36;
  --color-info-text: #A6C5DC;
  --map-land: #1B1F1D;
  --map-road-major: #313834;
  --map-road-minor: #262C29;
  --map-park: #1E2823;
  --map-water: #1B262E;
  --map-building: #222724;
  --map-label: #949A96;
  --map-pin-default: #8DB8A8;
  --map-pin-active: #DFA08E;
  --map-pin-halo: #1F2321;
  --map-wish-fill: rgba(223, 160, 142, 0.16);
  --map-wish-stroke: #DFA08E;
  --shadow-none: none;
  --shadow-sm: none;
  --shadow-md: 0 4px 16px rgba(0, 0, 0, 0.24);
  --shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.34);
  --shadow-sheet: 0 -6px 24px rgba(0, 0, 0, 0.28);
  --shadow-pin: 0 2px 10px rgba(0, 0, 0, 0.38);
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0.01ms;
    --duration-base: 0.01ms;
    --duration-slow: 0.01ms;
  }
}
```

### 4.3 Color Contrast Summary (WCAG AA Verified)
- Light: `#1F2321` on `#F7F5F0` (`14.59:1`), `#525854` on `#FFFFFF` (`7.28:1`), `#666D68` on `#EFECE6` (`4.51:1`), `#FAF9F6` on `#3B6255` (`6.51:1`), `#FAF9F6` on `#A8523B` (`5.07:1`), `#2C4C41` on `#E3EDE8` (`7.91:1`), `#7D3A27` on `#F5E6E0` (`6.89:1`).
- Dark: `#ECEAE4` on `#161918` (`14.71:1`), `#ECEAE4` on `#282D2A` (`11.65:1`), `#B0B5B1` on `#282D2A` (`6.73:1`), `#949A96` on `#282D2A` (`4.88:1`), `#14221D` on `#8DB8A8` (`7.49:1`), `#24130E` on `#DFA08E` (`8.14:1`).

### 4.4 Anti-Patterns (STRICTLY FORBIDDEN)
1. **Do NOT wrap everything in bordered boxes.** Cards are defined by tonal background + soft low-opacity shadow (light) or stepped surface lightness (dark)—NOT borders. `1px` borders are allowed **only** for text inputs, focus rings, and internal dividers inside lists.
2. **No neon, glow, or bloom effects.** No saturated multi-stop gradients. No heavy glassmorphism blurs.
3. **Dark mode must NOT be pure black (`#000000`) with bright accents.** Use stepped tinted surfaces (`#161918` → `#1F2321` → `#282D2A` → `#323834`), softened pastel accents, and warm off-white text (`#ECEAE4`). Surfaces separate by lightness, not outlines or glow.
4. **Use color sparingly.** Most of the UI is neutral surfaces and text. Max **one** accent per screen; Terracotta is for active pins and Wishes only.
5. **No decorative icons, badges, or emojis** that carry no meaning (no sparkles, fire icons, `"Trending"`/`"Hot"` badges). **Max one primary button per screen.**
6. **Generous whitespace and consistent alignment.** Single-column feed on mobile (`>= 16px` horizontal padding). Never render permanent filter chip rows over the map.
7. **No lorem ipsum or generic Western placeholder addresses.** Every example must feel authentic to Lusaka.

### 4.5 Design Checklist (Run on EVERY Screen Before Finishing)
1. Single clear purpose definable in 5 words?
2. At most one filled `--color-primary` button visible?
3. Zero bordered boxes on cards/sections (borders only on inputs, focus, list dividers)?
4. Mostly neutral surfaces/text; Terracotta only on active pin/wish?
5. Dark mode uses `#161918` → `#1F2321` → `#282D2A` (zero `#000000`, zero glow)?
6. All text meets `>= 4.5:1` contrast?
7. Headings in `Fraunces`, UI/body/dates in `DM Sans` (`tabular-nums`)?
8. Zero decorative icons, emojis, or fake badges?
9. Generous `>= 16px` mobile padding; no permanent filter chip clutter on map?
10. All sample content realistic for Lusaka?
11. Touch targets `>= 48×48px`; loading skeleton, empty, error, and offline states handled?
12. Zero hardcoded hex colors in components (only `var(--...)` tokens)?

---

## 5. UX Rules & M0/M1 Screen Wireframes

- **One purpose per screen:** Secondary workflows always go to their own page (`Event Detail`, `Create Event`, `Edit Event`, `Auth`, `Profile`, `Settings`, `Admin`) or sheet (`Filter Sheet`, `Area Picker`).
- **Mobile Bottom Nav:** 3 tabs only (`Explore`, `Create`, `Profile`), hidden on detail/wizard/auth/settings/admin sub-pages.
- **Desktop (`>= 900px`):** `400px` left side feed + full-height map right pane.
- **Bottom Sheet Snaps (mobile):** `Peek (18%)`, `Half (48%, default — sets MapLibre bottom padding)`, `Expanded (92%)`.
- **Map Sync & Clustering:** `moveend` debounced `400 ms`; clusters at `zoom < 13`, individual pins `13–14.9`, title labels `>= 15`. Geolocation requested **only** when user taps `"Near me"`.

### M0/M1 Wireframes

**S1 — Explore (`/`):**
```text
  ( Q Search events or landmarks  | ≡• )
          (o) 3            (o)
                (●) Active
                                [◎]
  ─── drag handle ────────────────────
  8 events near Lusaka        · Filter
   [ 16:10 Poster Image / Typographic ]
   Sat, 20 Dec · 10:00
   Lusaka Python Meetup
   BongoHive · EastPark business block
   (Tech Meetup)  (Workshop)
  ────────────────────────────────────
   Explore        + Create     Profile
```

**S2 — Filter Sheet (overlay):**
```text
  ─── drag handle ────────────────────
  Filters                   Clear all
  When: (Upcoming) (Today) (This weekend) (Custom)
  Distance: (3 km) (5 km) (15 km) (30 km)
  Topics: (Tech Meetup) (Workshop) (Design & Art) ...
  [      Show 6 events (Primary)     ]
```

**S3 — Area Picker Sheet (overlay):**
```text
  ← Choose area
  [ Kabulonga                        ]
  ◎  Use my current location
  ────────────────────────────────────
  Kabulonga · Centro, Kabulonga Mall ›
  Mass Media · EastPark, Arcades     ›
  Longacres · Alliance Française     ›
```

**S4 — Event Detail (`/events/:eventId`):**
```text
  ← Back                           ···
  [       Full-width 16:10 Cover       ]
  Lusaka Python Meetup
  Sat, 20 Dec 2026 · 10:00 – 12:30 CAT
  (pin) BongoHive Consult
        Thabo Mbeki Rd, EastPark Mall, 2nd floor
  [     Get directions (Primary)     ]
  [  Mini Map Preview (pin centered)  ]
  About: Monthly talks & FastAPI clinic...
  (Tech Meetup) (Workshop)
  Hosted by: (CH) Chanda Banda       ›
```

**S5–S7 — Create Event Wizard (`/events/new` — 3 Short Steps):**
- *Step 1 (Basics):* Title, Start/End (CAT, end defaults +2h), 1–5 niche tag chips, Description → `"Next: Location"`.
- *Step 2 (Place & Landmark):* Optional venue lookup + Interactive pin-drop map + Required `Landmark hint` → `"Next: Flyer & preview"`.
- *Step 3 (Flyer & Publish):* Optional flyer upload (Canvas resize preview + KB size) + Live Event Card preview → `"Publish event"`.

**S8–S13 — Supporting Screens:**
- `S8` `/events/:id/edit`: Pre-filled edit form + `"Cancel event"` modal + `"Delete permanently"` modal.
- `S9` `/auth`: Email OTP (accepts `123456`) or `"Use password instead"`.
- `S10` `/profile`: Avatar, bio, `"My events"`, link to `/settings` (and `/admin` for admin user).
- `S11` `/users/:id`: Public organizer profile + hosted events + Report/Block overflow.
- `S12` `/settings`: Theme (`System`/`Light`/`Dark`), Offline simulation toggle, Cache info, Blocked users, Delete account.
- `S13` `/admin`: Tabs for `Tags & Niches`, `Reports Queue`, and `Seed Event`.

---

## 6. Execution Protocol (STRICT — Read Carefully)

1. **Build in stages. Start with STAGE 1 ONLY** (App shell, `design-tokens.css`, `src/api/` mock foundation, and the interactive Lusaka map with clickable sample pins + compact peek preview). Do NOT build Stages 2–4 yet.
2. **Stop after each stage** and ask for my explicit confirmation before continuing to the next stage prompt.
3. **Self-audit before stopping:** Run the **12-item Design Checklist** (Section 4.5) against every screen you built in that stage, fix any violations you catch, and explicitly list any rule that was broken (or confirm `"0 rules broken"` with brief evidence).
4. **Keep the prototype clean:** Write valid TypeScript, zero `fetch()` calls outside `src/api/`, and zero hardcoded hex values inside components.
