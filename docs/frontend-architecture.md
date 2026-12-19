# Frontend Architecture

**Framework:** React 18/19 + Vite + TypeScript (PWA)  
**Styling:** CSS custom properties from [design-tokens.css](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-tokens.css) (zero hardcoded hex literals in components)  
**Data-access rule:** **Every** server read/write lives inside `src/api/` — one exported function per API endpoint. Components never call `fetch()` or define seed/mock data.

---

## 1. Directory Structure (`src/`)

The frontend lives at the **repository root** so Google AI Studio's GitHub export drops straight into production with zero file moves.

```text
src/
├── main.tsx                     # App bootstrap, Theme init, QueryClientProvider, Router
├── App.tsx                      # Route table + lazy imports + global Toast / Offline banner
├── styles/
│   ├── design-tokens.css        # Copied verbatim from docs/design-tokens.css
│   └── global.css               # Base reset, Fraunces/DM Sans font bindings, focus rings
├── config/
│   └── env.ts                   # Typed wrapper over import.meta.env (fails fast on bad values)
├── api/                         # === ENFORCED DATA-ACCESS LAYER ===
│   ├── types.ts                 # Canonical DTOs matching docs/openapi.yaml (camelCase)
│   ├── client.ts                # HTTP wrapper (credentials, error envelope, VITE_USE_MOCK_API)
│   ├── config.ts                # getAppConfig, listTags, searchAreas, suggestTag
│   ├── auth.ts                  # requestEmailOtp, verifyEmailOtp, register/login/logout, getCurrentUser
│   ├── users.ts                 # updateCurrentUser, deleteAccount, getUserProfile, listSavedEvents
│   ├── media.ts                 # uploadMedia (two-stage compressed Blob -> WebP URLs)
│   ├── events.ts                # listEvents, getEvent, create/update/cancel/deleteEvent, rsvp, save
│   ├── venues.ts                # searchVenues, createVenue
│   ├── following.ts             # followTarget, unfollowTarget, listNotifications, push sub
│   ├── wishes.ts                # listWishes, getWish, createWish, back/unbackWish, fulfilWish
│   ├── safety.ts                # submitReport, blockUser, unblockUser, listBlockedUsers
│   ├── admin.ts                 # niche/tag CRUD, reports queue, user status, seed event, venues, analytics
│   ├── index.ts                 # Single barrel export imported by hooks/pages
│   └── mocks/                   # Prototype-only; stripped from prod API path when flag is false
│       ├── seedLusaka.ts        # Realistic Lusaka niches, tags, areas, venues, 12 events, demo users
│       ├── mockStore.ts         # Stateful localStorage engine + bbox/tag/date/trigram-like filtering
│       └── handlers.ts          # Mock implementations matching every src/api/*.ts signature
├── hooks/
│   ├── useAppConfig.ts          # Fetches active niche config & tags via React Query
│   ├── useEvents.ts             # Debounced viewport/filter event query + offline snapshot sync
│   ├── useGeolocation.ts        # Lazy navigator.geolocation trigger (only on "Near me" tap)
│   ├── useOnlineStatus.ts       # Online/offline listener + last-sync timestamp
│   ├── useTheme.ts              # system | light | dark via data-theme + localStorage
│   └── useSheetDrag.ts          # Touch/pointer drag gesture physics for 3-snap bottom sheet
├── state/
│   ├── ExploreContext.tsx       # Lightweight UI state: bbox, filters, activeEventId, sheetSnap
│   └── AuthContext.tsx          # Cached session user from getCurrentUser() + auth redirect intent
├── lib/
│   ├── mapStyle.ts              # PMTiles protocol setup + pastel basemap style + OpenFreeMap fallback
│   ├── directions.ts            # Builds Google Maps, Waze, and geo: deep-link URLs
│   ├── imageCompress.ts         # Client Canvas resize (max 1400 px WebP q=0.80) before upload
│   ├── formatDate.ts            # Formats UTC ISO timestamps in config.defaultTimezone (Africa/Lusaka)
│   ├── offlineCache.ts          # IndexedDB/localStorage snapshot helper for events JSON
│   └── validation.ts            # Pure client form validators mirroring backend rules
├── components/
│   ├── ui/                      # Design-system primitives (Button, Input, Chip, Modal, Toast, Skeleton, EmptyState, Avatar, ListItem)
│   ├── map/                     # MapCanvas, EventPinLayer, ClusterBadge, WishAreaLayer, PinDropPicker
│   ├── event/                   # EventCard, TypographicPoster, VenueRow, DirectionsActions
│   ├── sheet/                   # BottomSheet (Peek / Half / Expanded)
│   ├── filter/                  # SearchBarPill, FilterSheet, AreaPickerSheet
│   ├── layout/                  # AppShell, BottomNav, DesktopSidePane, OfflineBanner
│   └── safety/                  # ReportModal, BlockConfirmDialog
└── pages/                       # One purpose per route
    ├── ExplorePage.tsx          # "/" — Full-screen map + bottom sheet (desktop split-pane)
    ├── EventDetailPage.tsx      # "/events/:eventId" — Dedicated event page
    ├── CreateEventPage.tsx      # "/events/new" — 3-step event creation wizard
    ├── EditEventPage.tsx        # "/events/:eventId/edit" — Edit, cancel, or delete owned event
    ├── AuthPage.tsx             # "/auth" — Email OTP / Password sign-in & sign-up
    ├── ProfilePage.tsx          # "/profile" — Current user profile & My Events
    ├── UserProfilePage.tsx      # "/users/:userId" — Public organizer profile
    ├── SettingsPage.tsx         # "/settings" — Theme, offline cache info, privacy, delete account
    ├── NotFoundPage.tsx         # "*" — Calm 404 with link back to Lusaka map
    ├── WishesPage.tsx           # "/wishes" — Lazy-loaded (M4)
    └── AdminPage.tsx            # "/admin" — Lazy-loaded tag/niche config & moderation queue
```

---

## 2. Enforced `src/api/` Data-Access Layer

### 2.1 Why This Boundary Matters
The prototype is built in Google AI Studio with mock data and later connected to a live FastAPI + PostGIS backend in Antigravity. Enforcing a strict boundary ensures:
1. Switching from mock data to FastAPI requires changing **one environment variable** (`VITE_USE_MOCK_API=false`) and setting `VITE_API_BASE_URL`—zero edits inside `src/pages/` or `src/components/`.
2. Every request/response DTO matches [openapi.yaml](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/openapi.yaml) identically.

### 2.2 ESLint Enforcement Rules

Add these rules to `eslint.config.js` so CI and local linting reject violations automatically:

```js
// eslint.config.js (excerpt)
{
  files: ['src/components/**/*.{ts,tsx}', 'src/pages/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-globals': [
      'error',
      { name: 'fetch', message: 'Use src/api/* functions instead of calling fetch directly.' },
    ],
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          { group: ['**/api/mocks/*'], message: 'Components must never import mock data directly.' },
          { group: ['**/api/client'], message: 'Use domain modules exported from src/api.' },
        ],
      },
    ],
  },
}
```

### 2.3 Dual-Mode Client Pattern (`src/api/client.ts`)

```ts
import { env } from '../config/env';

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string>;
  };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${env.apiBaseUrl}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = isFormData
    ? { ...(options.headers ?? {}) }
    : { 'Content-Type': 'application/json', ...(options.headers ?? {}) };

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  if (!res.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await res.json()) as ApiErrorPayload;
    } catch {
      // Non-JSON proxy/network error
    }
    throw new ApiError(
      res.status,
      payload?.error.code ?? 'NETWORK_ERROR',
      payload?.error.message ?? 'Something went wrong. Please try again.',
      payload?.error.fieldErrors,
    );
  }
  return (await res.json()) as T;
}

export const isMockMode = (): boolean => env.useMockApi;
```

### 2.4 Domain Module Contract (1-to-1 With `docs/api.md`)

Every function checks `if (isMockMode()) return mockHandlers.<fn>(...)` before delegating to `apiRequest()`.

| File | Exported Functions (Exact Names) |
| --- | --- |
| `src/api/config.ts` | `getAppConfig(niche?)`, `listTags(nicheSlug?, includeInactive?)`, `searchAreas(query?)`, `suggestTag(payload)` |
| `src/api/auth.ts` | `requestEmailOtp(payload)`, `verifyEmailOtp(payload)`, `registerWithPassword(payload)`, `loginWithPassword(payload)`, `logout()` |
| `src/api/users.ts` | `getCurrentUser()`, `updateCurrentUser(payload)`, `deleteAccount(payload)`, `getUserProfile(userId)`, `listSavedEvents(cursor?)` |
| `src/api/media.ts` | `uploadMedia(file, purpose)` |
| `src/api/events.ts` | `listEvents(params)`, `getEvent(eventId)`, `createEvent(payload)`, `updateEvent(eventId, payload)`, `cancelEvent(eventId, payload?)`, `deleteEvent(eventId)`, `setEventRsvp(eventId, status)`, `removeEventRsvp(eventId)`, `saveEvent(eventId)`, `unsaveEvent(eventId)`, `listEventRsvps(eventId, status?)`, `decideEventRsvp(eventId, userId, status)` |
| `src/api/venues.ts` | `searchVenues(params)`, `createVenue(payload)` |
| `src/api/following.ts` | `followTarget(payload)`, `unfollowTarget(targetType, targetId)`, `listNotifications(cursor?)`, `markNotificationsRead(ids?)`, `registerPushSubscription(sub)` |
| `src/api/wishes.ts` | `listWishes(params)`, `getWish(wishId)`, `createWish(payload)`, `backWish(wishId)`, `unbackWish(wishId)`, `fulfilWish(wishId, eventPayload)` |
| `src/api/safety.ts` | `submitReport(payload)`, `blockUser(userId)`, `unblockUser(userId)`, `listBlockedUsers()` |
| `src/api/admin.ts` | `adminCreateNiche(payload)`, `adminUpdateNiche(nicheId, payload)`, `adminCreateTag(payload)`, `adminUpdateTag(tagId, payload)`, `adminListReports(status?, cursor?)`, `adminResolveReport(reportId, payload)`, `adminUpdateUserStatus(userId, payload)`, `adminSeedEvent(payload)`, `adminUpdateVenue(venueId, payload)`, `adminMergeVenues(payload)`, `adminGetAnalytics(days?)` |

*(Mock store behavior in `src/api/mocks/mockStore.ts`: simulates `~180–250 ms` network latency so loading skeletons are exercised; persists newly created/edited/cancelled events, profile updates, blocks, reports, and tag/niche toggles in `localStorage` under `pano_mock_db_v1`; computes bounding-box filtering, tag intersection, Lusaka date-preset filtering, and case-insensitive substring matching across `title`, `tags`, `venueName`, and `landmarkHint`; accepts OTP code `123456`.)*

---

## 3. State Management

Keep state intentionally simple — no Redux, MobX, or complex global stores.

| State Category | Tool | What Lives Here | Why |
| --- | --- | --- | --- |
| **Server / Remote Data** | `@tanstack/react-query` | `config`, `events`, `eventDetail`, `areas`, `venues`, `currentUser`, `userProfile`, `wishes`, `adminReports` | Caching, request deduplication, stale-while-revalidate, easy invalidation after create/edit/cancel/block, and clean offline fallback integration. |
| **URL-Synced Filter & Route State** | `react-router-dom` `useSearchParams` | `niche`, `tags`, `date`, `radius`, `q` | Shareable URLs, browser back/forward works naturally between Filter Sheet, Event Detail, and Explore. |
| **Ephemeral Map & Sheet UI State** | `ExploreContext` (`useReducer`) | `bbox`, `mapCenter`, `zoom`, `activeEventId`, `sheetSnap` (`peek` \| `half` \| `expanded`), `areaJumpTarget` | Avoids prop drilling between `MapCanvas`, `BottomSheet`, and `EventCard` without triggering full-app re-renders. |
| **Wizard Draft State** | `sessionStorage` (`useEventDraft`) | In-progress 3-step Create Event fields (text/coords/tags, excluding large binary blob) | Protects organizers on patchy connections from losing input if the tab reloads or redirects through `/auth`. |
| **Theme & Auth Redirect** | `localStorage` / `AuthContext` | `pano_theme` (`system` \| `light` \| `dark`), `returnTo` path | Prevents flash of wrong theme on boot; resumes intended action (`/events/new`) after sign-in. |

---

## 4. Routing Table

| Path | Page Component | Loading Strategy | Bottom Nav Visible? | Purpose |
| --- | --- | --- | --- | --- |
| `/` | `ExplorePage` | Eager (MapLibre chunk lazy-loaded inside) | Yes | Map + synced bottom sheet (desktop split-pane) |
| `/events/new` | `CreateEventPage` | Lazy chunk | No (focused wizard) | 3-step event creation wizard (prompts `/auth` cleanly) |
| `/events/:eventId` | `EventDetailPage` | Lazy chunk | No (own page) | Poster, details, landmark hint, directions, report/owner actions |
| `/events/:eventId/edit` | `EditEventPage` | Lazy chunk | No (focused editor) | Edit, cancel, or delete own event |
| `/auth` | `AuthPage` | Lazy chunk | No (focused auth) | Email 6-digit OTP or Email/Password sign-in / sign-up |
| `/profile` | `ProfilePage` | Lazy chunk | Yes | Signed-in user profile, My Events, Saved (M3), link to Settings |
| `/users/:userId` | `UserProfilePage` | Lazy chunk | No (own page) | Public organizer profile + upcoming/past hosted events |
| `/settings` | `SettingsPage` | Lazy chunk | No (own page) | Theme, notification prefs (M3), blocked users (M2), offline cache, delete account |
| `/wishes` | `WishesPage` | Lazy chunk (guarded by `config.activeNiche.wishesEnabled`) | Yes (M4 only) | Browse area wishes ranked by supporters + create wish |
| `/admin` | `AdminPage` | Lazy chunk (guarded by `role === 'admin'`) | No (own page) | Tag & niche manager (M1), report queue & seeding (M2) |
| `*` | `NotFoundPage` | Lazy chunk | Yes | Calm 404 screen with return button to map |

---

## 5. Basemap Style & Sandbox Fallback (`src/lib/mapStyle.ts`)

1. **Production mode (`VITE_PMTILES_URL` is set):** Registers `new pmtiles.Protocol()` with `maplibregl.addProtocol('pmtiles', protocol.tile)`, loads `pmtiles://${env.pmtilesUrl}`, and applies our custom warm-pastel cartography style JSON (light land `#F2EFE9`, dark land `#1B1F1D`) keyed to the active theme.
2. **AI Studio / preview fallback (`VITE_PMTILES_URL` is blank):** Uses key-free **OpenFreeMap** vector tiles (`https://tiles.openfreemap.org/styles/positron` light / restyled dark layers) overridden with our exact land, water, park, and road hex tokens so Lusaka streets render live in preview without needing an R2 bucket first.
3. **Never** depend on Mapbox, Google Maps JS, MapTiler keys, or any paid tile URL.

---

## 6. Environment Variables (`.env.example`)

Copy to `.env.local` for local development. Only `VITE_*` variables are exposed to the browser bundle — never put secret keys here.

```dotenv
# ----------------------------------------------------------------------------
# Frontend Public Configuration (.env.example)
# Copy to .env.local and fill in values per environment.
# ----------------------------------------------------------------------------

# Product branding (configurable without code edits)
VITE_APP_NAME=Pano

# Data source toggle:
#   true  = stateful localStorage mock layer in src/api/mocks/ (AI Studio / UI dev)
#   false = real FastAPI backend at VITE_API_BASE_URL (local Docker / production)
VITE_USE_MOCK_API=true

# Backend REST API base URL (used when VITE_USE_MOCK_API=false)
VITE_API_BASE_URL=http://localhost:8000/api/v1

# Self-hosted Lusaka PMTiles archive URL (served over HTTP Range Requests)
# Leave blank ONLY in prototype preview mode to use key-free OpenFreeMap fallback.
# Production example: https://media.example.com/tiles/lusaka.pmtiles
VITE_PMTILES_URL=

# Default niche slug requested on initial boot (falls back to server default if empty)
VITE_DEFAULT_NICHE_SLUG=lusaka-makers-tech

# Initial map viewport fallback before /api/v1/config responds (Lusaka, Zambia)
VITE_MAP_DEFAULT_LAT=-15.4167
VITE_MAP_DEFAULT_LNG=28.2833
VITE_MAP_DEFAULT_ZOOM=12.2

# Enable mock-mode helper UI (e.g., offline simulation toggle in /settings)
# Always false in production builds.
VITE_ENABLE_DEV_CONTROLS=true
```
