# System Design Document

**Project:** Local Events Map Platform (working codename: **Pano**)  
**Reference:** `Software Requirements Specification Local Events Map Platform.md` (v0.1 Draft, source of truth)  
**Tracker:** `Events Map Platform Project Tracker.xlsx`  
**Market:** Lusaka, Zambia (`Africa/Lusaka`, UTC+02:00)

---

## 1. SRS Review: Gaps, Contradictions, Risky Requirements & Assumptions

The SRS and Project Tracker are clear and well-scoped. Before designing the database, API, and UI, the following gaps, contradictions, and risky areas were identified and resolved with explicit assumptions so design and implementation proceed without stalling.

| # | SRS / Tracker Reference | Gap, Contradiction, or Risk | Assumption Made for This Design |
| --- | --- | --- | --- |
| **1** | `FR-EVT-2` (Must, M1) vs `FR-VEN-1`, `FR-VEN-2`, `FR-VEN-3` (Should, M3) | M1 requires placing an event *"by dropping a pin on the map or choosing an existing venue"*, yet saving reusable venues and venue autocomplete are scheduled in M3. | Ship the `venues` table in **M1** pre-seeded via migration with ~10–30 well-known Lusaka venues (e.g. BongoHive, EastPark Mall, Alliance Française, Foxdale Court, Manda Hill, Levy Junction, Showgrounds, UNZA). M1 offers basic search/select over seeded venues **or** a custom pin drop + mandatory `landmark_hint`. Auto-creating public venues from organizer pin drops, proximity+usage autocomplete ranking, and admin duplicate-venue merging stay in **M3**. |
| **2** | `FR-MAP-3` (Must, M1) vs §2.4 & §6.8 (no paid map APIs) | Users must be able to *"search and choose an area manually"* without relying on paid geocoding APIs or weak OSM street addresses in Lusaka. | Add a seeded `areas` gazetteer table containing Lusaka neighborhoods and prominent landmarks (Kabulonga, Woodlands, Longacres, Rhodes Park, Roma, Olympia, Northmead, Chelston, Chalala, Chilenje, CBD, Avondale, Jesmondine, Mass Media, Ibex Hill, etc.) with center coordinates and default zoom. Area search runs locally in PostgreSQL via `pg_trgm` + `tsvector` at zero vendor cost. |
| **3** | SRS §4 Data Requirements vs `FR-EVT-6` & `FR-EVT-7` | §4 defines `SavedEvent` (personal bookmarks) but omits an RSVP/attendance entity required for *"I'm going"* counts (`FR-EVT-6`) and private event approval (`FR-EVT-7`). | Include the `event_rsvps` table (`status`: `going`, `interested`, `pending_approval`, `approved`, `declined`) in `schema.sql` from Day 1 to prevent breaking schema migrations later. Do not expose M3/M5 RSVP UI in M0/M1. |
| **4** | `FR-EVT-8` (Must, M1) & missing timezone specification | *"Past events are hidden from default views"* does not define whether the cutoff is `starts_at` or `ends_at`, nor whether `ends_at` is required, nor which timezone governs *"today"* / *"this weekend"*. | Store all timestamps as `TIMESTAMPTZ` (UTC). Evaluate *"today"* and *"this weekend"* in the configured niche/city timezone (`Africa/Lusaka`, UTC+02:00). Require `ends_at` (`CHECK (ends_at > starts_at)`); the Create Event UI defaults `ends_at` to `starts_at + 2 hours`. Hide an event from default browse only once `ends_at < now()`, so events currently in progress remain visible. |
| **5** | SRS §1.2 *"In scope for v1"* vs §7 Release Plan & Tracker | §1.2 puts reporting, blocking, and moderation in v1, while the Release Plan splits them across **M1** (Core events) and **M2** (Safety & seeding). Also `FR-ACC-4` (account deletion) is Must in SRS, placed in M2 in Tracker, and `FR-ADM-1` (admin tag/niche management) is Must in M1 in Tracker. | Treat **M1** as a closed-alpha milestone (friends & recruited seed organizers only) and **M2** as the **public soft-launch gate**. Basic IP rate-limiting middleware ships in M1 for abuse hygiene; full report/block UI, admin moderation queue, per-account rate limits, and self-service account deletion ship in M2. The Google AI Studio prototype includes lightweight UI previews for these flows in Stage 4 so the handoff covers all Must screens. |
| **6** | `FR-ACC-1` (Must, M1) vs §6.8 (low cost) & §9 (open auth decision) | Spec allows *"email or phone number plus a password or one-time code"*, which leaves SMS cost risk open in Zambia. | Launch M1/M2 with **Email 6-digit OTP + Email/Password** (optional Google OAuth hook) at $0 variable cost. Keep `users.phone_e164` as a nullable unique column with `CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)` so Zambian SMS or WhatsApp OTP can be turned on later without altering the schema. |
| **7** | `FR-EVT-4` (Must, M1) cancel vs delete semantics | Organizers can *"edit, cancel or delete"* their own events, without defining attendee visibility for each action. | **Cancel** sets `status = 'cancelled'`: removes the event from default map/list discovery, keeps direct `/events/:id` links and saved cards reachable with a clear `"Cancelled"` banner so attendees do not turn up at an empty venue. **Delete** soft-deletes (`status = 'deleted'`, `deleted_at = now()`): returns `404` to public viewers while retaining audit rows for moderation/dispute history. |
| **8** | SRS §4 Spatial Privacy (`FR-EVT-7`, `FR-WSH-1`) | Private events must never expose exact coordinates to unapproved users, and wishes must be stored/displayed at reduced precision. Risk: random per-request jitter lets attackers average responses to triangulate exact coordinates. | **Wishes:** Snap coordinates server-side on write to 3 decimal places (`~110 m` grid) via database trigger + store `radius_meters` (`300–5000 m`, default `1000 m`). Never persist raw wish GPS coords. **Private events (M5):** Compute a single deterministic `approx_location` on write (snapped to nearest `~400 m` grid / neighborhood offset), and omit `location`, `venue_id`, and `landmark_hint` in FastAPI serialization unless viewer is the organizer, an admin, or holds an `approved` RSVP. |
| **9** | `FR-MOD-2` (Must, M2) blocking semantics | *"Users can block other users"* does not specify whether blocking is one-way or mutual, or how shared views handle it. | Apply **mutual visibility filtering** at the API query layer: if A blocks B, neither sees the other's events, wishes, or profile, and neither can RSVP to the other's events or back the other's wishes. Visitors (unauthenticated) are unaffected. |
| **10** | §6.2 Offline PWA & §6.1 Mobile Data Budget | *"The PWA shows a useful offline state and cached recent events when offline"* could accidentally download huge Zambia tile sets or bloat storage on mid-range Android phones. | Extract **Lusaka metro** PMTiles (`~8–14 MB`, zooms 0–15) instead of full-country high-zoom tiles. Never pre-download the whole PMTiles archive on install. Cache only: app shell, last-fetched events JSON (IndexedDB, 24 h freshness banner), thumbnails (max 120 items), and an LRU-capped **15 MB** budget of viewed tile byte ranges. |

---

## 2. System Architecture

### 2.1 Components & Communication

1. **PWA Client (React + Vite + TypeScript on Cloudflare Pages):**
   - Loads small static app shell over HTTPS (`HTTP/3`, Brotli).
   - Lazy-loads `maplibre-gl` + `pmtiles` chunk on the home map route.
   - All backend communication flows exclusively through `src/api/` using cookie-based sessions (`credentials: 'include'`) over REST JSON (`/api/v1/...`).
   - Fetches vector map tiles directly from Cloudflare R2/CDN using HTTP `Range: bytes=...` requests via the `pmtiles://` protocol handler.
   - Fetches compressed WebP event flyers and avatars directly from Cloudflare R2/CDN.
   - Hands off directions via external deep-links (`https://www.google.com/maps/dir/?api=1&destination=...`, Waze, or `geo:lat,lng?q=...`) — never computes turn-by-turn routing internally.
2. **Cloudflare Edge & R2 Object Storage:**
   - Terminates edge DNS/CDN for Cloudflare Pages (frontend assets) and `media.<domain>` (R2 bucket containing `lusaka.pmtiles`, `events/{id}/cover.webp`, `events/{id}/thumb.webp`, `avatars/{id}.webp`).
   - Cache Rule caches PMTiles range responses aggressively at the edge to minimize R2 Class B operations and latency.
3. **Caddy 2 Reverse Proxy (Docker on Hetzner VPS):**
   - Automatic TLS certificates (Let's Encrypt), HTTP/3, zstd/gzip compression, request size caps (6 MB max upload), security headers (CSP, HSTS, X-Content-Type-Options), and basic edge IP throttling.
   - Proxies `/api/*` to FastAPI (`127.0.0.1:8000`).
4. **FastAPI Backend + Background Scheduler (Docker on Hetzner VPS):**
   - Stateless REST API with Pydantic v2 validation, SQLAlchemy 2.0 + GeoAlchemy2 async/sync sessions, Argon2id password hashing, and first-party session verification.
   - Owns **image ingestion**: validates magic bytes, strips EXIF/GPS metadata, resizes with `Pillow` to `1200w` cover + `480w` thumb WebP, and uploads to R2 via S3 API (`boto3`).
   - Owns **spatial privacy stripping**: private event exact fields are removed before JSON serialization.
   - Runs lightweight in-process periodic jobs (APScheduler inside a single worker or separate minimal cron container) for wish expiry (`expires_at < now()`), expired OTP/session cleanup, and notification dispatch (email via Resend; Web Push via `pywebpush` in M3/M4).
5. **PostgreSQL 16 + PostGIS 3.4 (Docker on Hetzner VPS):**
   - Internal Docker network only (never exposed to the public internet).
   - Stores all relational entities, `geography(Point, 4326)` spatial columns, `GIST` indexes, `pg_trgm` fuzzy landmark/venue indexes, and niche/tag configuration.
   - Daily cron runs `pg_dump --format=custom`, encrypts with `age`/`gpg`, uploads to a private R2 backup bucket with 30-day retention, and pings a health-check URL.

### 2.2 Component Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["User Device (Mid-Range Android / Desktop)"]
    PWA["React + Vite PWA (MapLibre GL JS + Workbox SW)"]
    IDB["IndexedDB / Cache Storage (Events + 15 MB Tile LRU)"]
    EXTMAP["External Maps App (Google Maps / Waze / geo:)"]
  end

  subgraph CF["Cloudflare Edge"]
    PAGES["Cloudflare Pages (Static JS/CSS Shell)"]
    R2TILES["R2 Bucket: lusaka.pmtiles (HTTP Range Requests)"]
    R2MEDIA["R2 Bucket: WebP Flyers & Avatars"]
    R2BKP["R2 Bucket: Encrypted Daily pg_dump"]
  end

  subgraph VPS["Hetzner Cloud VPS (Docker Compose)"]
    CADDY["Caddy 2 (TLS / HTTP3 / Upload Cap)"]
    API["FastAPI Backend (Auth, Spatial Queries, Pillow, Privacy)"]
    JOBS["Scheduled Tasks (Wish Expiry, Notifications, Cleanup)"]
    DB["PostgreSQL 16 + PostGIS 3.4 + pg_trgm"]
  end

  subgraph ThirdParty["External Services"]
    EMAIL["Resend / SES (Email OTP & Alerts)"]
    PUSH["Web Push Services (M3/M4)"]
  end

  PWA <-->|"HTML/JS/CSS"| PAGES
  PWA <-->|"Cache API / Offline Fallback"| IDB
  PWA -->|"Range: bytes=..."| R2TILES
  PWA -->|"GET WebP images"| R2MEDIA
  PWA -->|"Deep-link URI"| EXTMAP
  PWA <-->|"REST JSON /api/v1 (Cookie)"| CADDY
  CADDY <--> API
  API <--> DB
  API -->|"S3 PutObject WebP"| R2MEDIA
  API -->|"Send OTP / Reset"| EMAIL
  JOBS <--> DB
  JOBS --> EMAIL
  JOBS --> PUSH
  DB -.->|"Daily encrypted backup"| R2BKP
```

### 2.3 Data Flow: Browse Nearby Events (Map + List + PMTiles)

```mermaid
sequenceDiagram
  autonumber
  actor User as Visitor / Attendee
  participant PWA as React PWA (MapLibre)
  participant SW as Service Worker / IDB
  participant R2 as Cloudflare R2 (CDN)
  participant API as FastAPI (/api/v1)
  participant DB as PostgreSQL + PostGIS

  User->>PWA: Open app (home route "/")
  PWA->>SW: Load cached app shell + last niche config
  PWA->>API: GET /api/v1/config (active niche, tags, map bounds)
  API->>DB: Query enabled niches, active tags
  DB-->>API: Launch niche "lusaka-makers-tech" + 8 tags
  API-->>PWA: 200 AppConfig

  par Load Vector Basemap
    PWA->>R2: GET lusaka.pmtiles (Range: bytes=0-16383 header)
    R2-->>PWA: 206 Partial Content (PMTiles directory)
    PWA->>R2: GET lusaka.pmtiles (Range: visible Lusaka tiles)
    R2-->>PWA: 206 Partial Content (MVT tiles)
  and Load Events in Viewport
    PWA->>API: GET /api/v1/events?bbox=...&niche=lusaka-makers-tech&datePreset=upcoming
    API->>DB: ST_Intersects + ends_at > now() + block filter + tag filter
    DB-->>API: Event rows + aggregate counts (less than 500 ms)
    API-->>PWA: 200 EventListResponse (masked coords if private)
    PWA->>SW: Save snapshot to IndexedDB for offline fallback
  end

  User->>PWA: Pan/zoom map (400 ms debounce on moveend)
  PWA->>API: GET /api/v1/events?bbox=... (updated bounds)
  API-->>PWA: Updated pins & bottom sheet cards

  User->>PWA: Tap card in bottom sheet
  PWA->>PWA: Highlight matching pin in Laterite Terracotta & pan gently
```

### 2.4 Data Flow: Create Event with Pin Drop & Image Compression

```mermaid
sequenceDiagram
  autonumber
  actor Org as Organizer
  participant UI as Create Event Wizard (/events/new)
  participant Canvas as Browser Canvas API
  participant API as FastAPI (/api/v1)
  participant R2 as Cloudflare R2
  participant DB as PostgreSQL + PostGIS

  Org->>UI: Step 1 - Title, description, start/end (CAT), niche tags
  Org->>UI: Step 2 - Drop pin on Lusaka map (or pick seeded venue) + landmark hint
  Org->>UI: Step 3 - Choose flyer image (optional)
  UI->>Canvas: Client resize to max 1400 px width, WebP q=0.80 (~150-350 KB)
  Canvas-->>UI: Compressed Blob preview (saves mobile data)

  Org->>UI: Tap "Publish event"
  UI->>API: POST /api/v1/uploads/media (multipart/form-data)
  API->>API: Validate magic bytes (JPEG/PNG/WebP), max 5 MB, rate limit
  API->>API: Pillow strip EXIF/GPS, encode 1200w cover + 480w thumb WebP
  API->>R2: PutObject cover.webp & thumb.webp (immutable cache)
  R2-->>API: 200 OK
  API-->>UI: 201 { mediaId, coverUrl, thumbUrl }

  UI->>API: POST /api/v1/events (title, tags, lat/lng, venueId, landmarkHint, mediaId)
  API->>API: Check auth, account status, per-account rate limit, validate coords in bounds
  API->>DB: INSERT events + event_tags (trigger updates search_vector)
  DB-->>API: Event created
  API-->>UI: 201 EventDetail
  UI->>Org: Navigate to /events/{id} with confirmation toast
```

### 2.5 Data Flow: Fulfil a Wish -> Convert to Event & Notify Supporters (M4)

```mermaid
sequenceDiagram
  autonumber
  actor Org as Organizer
  participant UI as Wishes / Fulfil Screen
  participant API as FastAPI (/api/v1)
  participant DB as PostgreSQL + PostGIS
  participant Jobs as Background Dispatcher
  participant Notify as Email / Web Push

  Org->>UI: Browse area wishes ranked by supporter count
  UI->>API: GET /api/v1/wishes?bbox=...&sort=supporters_desc
  API->>DB: Active open wishes (expires_at > now())
  DB-->>API: Wish list (approx_location snapped to ~110 m grid)
  API-->>UI: 200 WishListResponse

  Org->>UI: Tap "Host this event" on Wish #W
  UI->>UI: Pre-fill 3-step Create Event wizard (tags, approx area center, wish summary)
  Org->>UI: Pick exact public venue, exact date/time, landmark hint & tap Publish
  UI->>API: POST /api/v1/wishes/{wishId}/fulfil (CreateEventRequest payload)

  API->>DB: BEGIN transaction
  API->>DB: SELECT wish FOR UPDATE (verify status = 'open')
  API->>DB: INSERT events (linked source_wish_id) + event_tags
  API->>DB: UPDATE wishes SET status = 'fulfilled', fulfilled_by_event_id = newEventId
  API->>DB: SELECT DISTINCT user_id FROM wish_supports WHERE wish_id = W
  API->>DB: INSERT notifications rows for creator + all supporters
  API->>DB: COMMIT
  API-->>UI: 201 { event, wish }

  loop Async batch delivery
    Jobs->>DB: Poll undelivered notifications respecting user preferences
    Jobs->>Notify: Send Web Push / Email ("A wish you backed is now an event!")
    Jobs->>DB: Mark delivered_at
  end
```

---

## 3. Seven Key Engineering Decisions

### 3.1 Authentication in Zambia (Phone OTP vs Email, SMS Cost)

**Context:** Lusaka users often prefer phone numbers over email, and `FR-ACC-1` allows email *or* phone. However, international-gateway SMS to Zambian networks (MTN, Airtel, Zamtel) costs **$0.06–$0.18 per SMS** with additional ZICTA/carrier sender-ID registration delays and high exposure to SMS-pumping toll fraud—which violates the low fixed cost constraint (§6.8).

**Recommendation:**
- **M1 / M2 Launch:** **Email 6-digit OTP + Email/Password** (with optional Google OAuth button where appropriate for Android Chrome users who already have Google accounts signed in). Cost: **$0/mo** on Resend's free tier (3,000 emails/mo).
- **Schema readiness:** Keep `users.email` (`CITEXT UNIQUE`) and `users.phone_e164` (`TEXT UNIQUE`) both nullable with `CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)`. Store OTP hashes in `auth_otp_codes` with `channel` (`'email' | 'sms' | 'whatsapp'`).
- **Session transport:** First-party opaque random token stored hashed in `auth_sessions`, sent as an `HttpOnly`, `Secure`, `SameSite=Lax` cookie (30-day rolling expiry). Easy to revoke immediately on account suspension (`FR-MOD-3`) or deletion (`FR-ACC-4`).
- **Future trigger for phone OTP:** Add WhatsApp Cloud API or local Zambian SMS aggregator OTP only once real usage shows email drop-off during sign-up/publishing, protected by Cloudflare Turnstile and strict per-IP/per-prefix daily spend caps.

### 3.2 Image Upload and Compression

**Context:** Organizers on mid-range Android devices often upload 3–8 MB camera photos or heavy WhatsApp poster PNGs over costly 3G/4G bundles. Attendees browsing poster-forward feeds must not pay huge data bills or wait seconds per card.

**Recommendation (Two-Stage Pipeline):**
1. **Client-side pre-compression (before upload):** Resize via `createImageBitmap` + offscreen `<canvas>` to max `1400 px` longest edge, convert to WebP (`quality: 0.80`; JPEG fallback if browser lacks WebP encode), reducing a 4 MB photo to ~150–350 KB *before* burning the organizer's upload data. Show an immediate local preview.
2. **Server-side validation & re-encoding (mandatory security gate):**
   - Accept max `5 MB` raw upload at Caddy and FastAPI.
   - Verify actual image magic bytes (`Pillow` + `Image.open`), not just file extension or `Content-Type`; reject animated GIFs, SVGs (XSS vector), and decompression bombs (`MAX_IMAGE_PIXELS`).
   - Strip **all EXIF/GPS/camera metadata** (`ImageOps.exif_transpose` first so phone rotation is preserved, then write fresh pixels with zero EXIF). This prevents leaking home GPS coordinates embedded in private/personal photos.
   - Output two canonical WebP variants to Cloudflare R2 with UUID keys and `Cache-Control: public, max-age=31536000, immutable`:
     - **Cover:** max width `1200 px`, `quality: 78` (target `<= 180 KB`).
     - **Thumbnail:** `480 px` width (4:3 or 3:2 preserved), `quality: 72` (target `<= 45 KB`).
   - Frontend uses `<img loading="lazy" decoding="async" srcset="...">` with explicit `aspect-ratio` to eliminate layout shift (CLS).

### 3.3 Search by Landmark and Venue Name

**Context:** Lusaka street addresses are inconsistent; users search phrases like *"EastPark"*, *"opposite Manda Hill"*, *"Kabulonga"*, *"Bongo Hive"*, or *"python meetup"*. Paid geocoding/search clusters violate cost constraints.

**Recommendation (Zero-Cost PostgreSQL Hybrid Search):**
- Maintain a weighted `tsvector` column `events.search_vector` updated by database trigger using PostgreSQL's **`'simple'`** text search dictionary (avoiding English stemming bugs on Zambian place names like *Chelston*, *Chilenje*, *Kabulonga*, *Rhodes Park*):
  - Weight `A`: `events.title` + linked `venues.name`
  - Weight `B`: `events.landmark_hint` + `areas.name` + tag names
  - Weight `C`: `events.description`
- Enable **`pg_trgm`** with `GIN (col gin_trgm_ops)` indexes on `events.title`, `events.landmark_hint`, `venues.name`, and `areas.name` so typos (*"Bongohive"*, *"East park"*, *"Kabuloga"*) still match cleanly.
- Query ranking blends exact/prefix matches, `ts_rank_cd`, `similarity()`, and optional geographic distance bias (`ST_Distance` from map center or user coordinates).
- Log zero-result normalized queries (no PII) into `search_logs` to power `FR-ADM-3` (M3) and uncover missing Lusaka venues/areas to seed.

### 3.4 Protection of Exact Locations for Private Events (`FR-EVT-7`, M5)

**Context:** Private events (home salons, invite-only gatherings) must never leak exact coordinates, venue names, or identifying landmark hints to unauthorized API callers—even via network inspection or averaging jittered responses across reloads.

**Recommendation:**
- Store exact `location` (`geography(Point, 4326)`), `venue_id`, and `landmark_hint` strictly on the `events` table, alongside a pre-computed **`approx_location`** column.
- When `visibility = 'private'`, compute `approx_location` **once on insert/update** using a deterministic grid snap + seeded HMAC offset (`~400 m` radius inside the neighborhood) keyed by `event.id` and a server secret. Repeated API calls always return the exact same approximate point, defeating triangulation/averaging attacks.
- Enforce spatial filtering using `approx_location` for unauthorized viewers so radius/bounding-box queries cannot be binary-searched to infer the true coordinate.
- In FastAPI's Pydantic response builder (`serialize_event_for_viewer`):
  - If `visibility == 'private'` and viewer is NOT (`organizer`, `admin`, or `event_rsvps.status == 'approved'`): return `location = approx_location`, `isLocationApproximate = true`, `venue = null`, `landmarkHint = null`, and hide directions deep-links (replace with `"Location revealed after host approval"`).

### 3.5 Rate Limiting and Moderation Tooling

**Context:** Solo-developer moderation burnout is a top SRS risk (§8). External Redis adds hosting cost/complexity at v1 scale.

**Recommendation:**
- **Rate limiting without Redis:** Implement sliding-window counters in FastAPI backed by a tiny PostgreSQL table (`rate_limit_buckets`) + Caddy per-IP burst limits:
  - Auth OTP send: `3 / 15 min` per email, `10 / hour` per IP.
  - Event creation: `5 / day` per standard account (`1 / hour` for accounts < 24 h old; `20 / day` for verified/admin).
  - Wish creation (M4): `2 / day` per account.
  - Report submission: `10 / day` per account.
  - Global public GET reads: `120 / min` per IP.
- **Auto-quarantine safety net:** If an event, wish, or profile created by an **unverified** account receives reports from **3 distinct registered users** within 24 hours, automatically set `status = 'flagged_hidden'`, hide it from public discovery, and surface it at the top of the admin queue.
- **Built-in lightweight admin queue (`/admin`, lazy-loaded route):** Protected by `role = 'admin'`, sharing the exact React app and design tokens—no separate admin app to deploy. Provides: (1) Open reports queue with one-tap *Dismiss / Remove Content / Restore / Suspend User*, (2) Tag & Niche CRUD + enable/disable toggle (`FR-ADM-1`), and (3) *Admin-Seeded Event* creation flag (`source = 'admin_seeded'`, `FR-ADM-2`).

### 3.6 Offline / PWA Caching Strategy

**Context:** Users in Lusaka frequently switch between 4G, patchy 3G, and brief dead zones. The app must feel fast on repeat visits and remain useful offline without filling up low-end phone storage.

**Recommendation (`vite-plugin-pwa` + Workbox):**
- **App shell (Precache):** HTML, hashed JS/CSS bundles, self-hosted/cached icon sprite, `manifest.webmanifest` (`~150–300 KB` total).
- **Config & API reads (`NetworkFirst`, 3.5 s timeout):** `/api/v1/config` and `/api/v1/events` fall back to cached JSON (also mirrored to IndexedDB with `lastUpdatedAt` timestamp). When offline, display a calm, muted ochre banner: *"You're offline — showing events saved 18 min ago."*
- **Flyer thumbnails (`CacheFirst`, capped):** Max `120` images, 7-day expiry (`maxEntries: 120`, `ExpirationPlugin`). Never cache full 1200w covers in background prefetch.
- **PMTiles byte ranges (`CacheFirst`, LRU capped):** Caches viewed `lusaka.pmtiles` `206` byte-range chunks up to a hard **15 MB** cap (`purgeOnQuotaError: true`). Do *not* precache the full archive on install.
- **Mutations (Create / Edit / Report):** Fail loudly with clear retry copy when offline; preserve in-progress Create Event wizard drafts inside `localStorage`/`sessionStorage` so a dropped connection never loses form work.

### 3.7 How Wishes Expire and Convert to Events (M4)

**Context:** Wishes signal latent demand (`FR-WSH-1..7`). Without decay rules, the map fills with stale requests that organizers stop trusting.

**Recommendation:**
- **Lifecycle state machine:** `open` → `fulfilled` | `expired` | `removed` (moderation).
- **Rolling inactivity TTL:** Configurable per niche (`niches.wish_ttl_days`, default **30 days**). Each *new unique supporter backing* extends `expires_at` to `LEAST(now() + wish_ttl_days, created_at + interval '90 days')`. This rewards active demand while capping lifetime at 90 days so obsolete wishes eventually clear.
- **Expiry job:** Hourly job marks `UPDATE wishes SET status = 'expired' WHERE status = 'open' AND expires_at <= now()`. Expired wishes leave the default map but remain visible in the creator's history with a one-tap *"Repost"* option.
- **Atomic fulfilment:** `POST /api/v1/wishes/{wishId}/fulfil` lets any organizer open the standard 3-step Create Event wizard pre-filled with the wish's tags, description summary, and approximate area center. On submit, a single DB transaction verifies `status = 'open'` (`SELECT ... FOR UPDATE`), creates the event with `source_wish_id`, marks the wish `fulfilled` with `fulfilled_by_event_id`, and inserts `notifications` rows for the creator and every supporter.
- **Duplicate/anti-spam hygiene:** Wish coordinates are snapped to `~110 m` (`3 decimal places`), creation is rate-limited (`2 / day`), and before publishing, the UI quietly shows active nearby wishes sharing the same tag so users back an existing wish instead of splitting demand.

---

## 4. Repository Structure, Environment Setup & Coding Conventions

### 4.1 Repository Structure (Zero-Move AI Studio Handoff)

Google AI Studio exports Vite + React apps at the repository root. Keeping the frontend at root means **zero files move** when cloned locally and extended with the Python backend.

```text
/                                   # Repository root (AI Studio export lives here)
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts                  # Vite + vite-plugin-pwa config
├── .env.example                    # Frontend public env vars (copied to .env.local)
├── public/
│   ├── manifest.webmanifest
│   ├── icons/                      # PWA maskable PNGs (192, 512)
│   └── offline.html
├── src/                            # Frontend source (see docs/frontend-architecture.md)
│   ├── api/                        # Enforced data-access layer + mocks/
│   ├── components/                 # Reusable UI primitives
│   ├── lib/                        # Map style, formatting, compression, deep-links
│   ├── pages/                      # One route per file (Explore, EventDetail, etc.)
│   ├── styles/
│   │   ├── design-tokens.css       # Canonical copied from docs/design-tokens.css
│   │   └── global.css
│   └── main.tsx
├── backend/                        # Added locally in Antigravity (ignored by AI Studio)
│   ├── pyproject.toml
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── alembic/versions/           # Database migrations (seeded from docs/schema.sql)
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, security headers, lifespan jobs
│   │   ├── config.py               # Pydantic BaseSettings from .env
│   │   ├── db.py                   # SQLAlchemy 2.0 session factory
│   │   ├── models/                 # ORM + GeoAlchemy2 models
│   │   ├── schemas/                # Pydantic v2 request/response DTOs (camelCase aliases)
│   │   ├── routers/                # config, auth, events, venues, areas, moderation, admin, wishes
│   │   └── services/               # image_pipeline.py, privacy.py, search.py, rate_limit.py, mailer.py
│   └── tests/
│       ├── test_spatial_queries.py # PostGIS radius, bbox, cutoff, trigram landmark tests
│       ├── test_permissions.py     # Auth, owner edit, admin-only, block & private-location tests
│       └── test_uploads.py         # Magic bytes, EXIF/GPS strip, WebP size tests
├── scripts/
│   ├── extract-lusaka-pmtiles.sh   # Extracts Zambia/Lusaka bbox from Geofabrik OSM PBF
│   └── backup-postgres-r2.sh       # Daily encrypted pg_dump -> R2 + healthcheck ping
├── docker-compose.yml              # db (postgis/postgis:16-3.4), api, caddy
├── Caddyfile                       # Reverse proxy, auto-TLS, upload limits, headers
└── docs/                           # This architecture, design system & prompt suite
```

### 4.2 Local Environment Setup (Backend + Frontend)

1. **Prerequisites:** Node.js 20+, Docker Desktop (or Engine + Compose), `curl`, and optionally `pmtiles` CLI for regenerating map extracts.
2. **Frontend prototype / dev:**
   - Copy `.env.example` to `.env.local`. Keep `VITE_USE_MOCK_API=true` for UI work without Docker, or set `VITE_USE_MOCK_API=false` + `VITE_API_BASE_URL=http://localhost:8000/api/v1` for full-stack testing.
   - `npm install` then `npm run dev`.
3. **Database + API:**
   - Copy `backend/.env.example` to `backend/.env`.
   - `docker compose up -d db`
   - `docker compose run --rm api alembic upgrade head` (applies `schema.sql` structure + Lusaka seed niche, tags, areas, and venues).
   - `docker compose up -d api` (serves FastAPI + interactive OpenAPI docs at `http://localhost:8000/docs`).
4. **PMTiles extract (M0):**
   ```bash
   # Requires pmtiles CLI (or run Protomaps Docker image)
   pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles \
     ./lusaka.pmtiles \
     --bbox=28.05,-15.65,28.60,-15.20 \
     --maxzoom=15
   ```
   *(Verify size ~8–14 MB and upload to Cloudflare R2 bucket with `Accept-Ranges: bytes` and CORS `GET, HEAD` allowed for the app origin.)*

### 4.3 Coding Conventions

- **Naming:**
  - SQL tables/columns: `snake_case`, plural table names (`event_rsvps`, `wish_supports`).
  - Python modules/functions: `snake_case`, full type hints checked with `ruff` + `mypy`.
  - JSON API wire format & TypeScript types: `camelCase` (configured via Pydantic `alias_generator=to_camel`, `populate_by_name=True`).
  - React components & route files: `PascalCase.tsx`; hooks: `useThing.ts`; CSS tokens: `--color-*`, `--space-*`, `--radius-*`.
- **Single source of truth for dates & geography:**
  - API timestamps are always **ISO-8601 UTC** (`2026-12-20T16:00:00Z`). Frontend formats display dates in `Africa/Lusaka` (`Intl.DateTimeFormat` with `timeZone: config.defaultTimezone`).
  - **Coordinate order rule (prevents classic GIS bugs):**
    - GeoJSON / MapLibre / PostGIS `ST_MakePoint`: **`[lng, lat]`** (`[28.2833, -15.4167]`).
    - REST API DTOs & Google Maps URLs: explicit named fields **`{ lat: number, lng: number }`** (`lat: -15.4167, lng: 28.2833`). Never pass anonymous 2-tuples across the API boundary.
- **No magic niche strings:** Frontend and backend read default niche slug, city bounds, timezone, and curated tags from `niches` / `GET /api/v1/config`. Hardcoding `"Tech Meetup"` or `"BongoHive"` inside business logic is forbidden (allowed only in seed SQL and mock data).
- **Mandatory automated tests (SRS §6.7):**
  - Every spatial query change runs against a real ephemeral PostGIS container in `pytest` (never SQLite mocks).
  - Every permission/privacy rule (`organizer`-only edit, `admin`-only tag/mod endpoints, mutual `blocks`, private event field stripping, wish coordinate snapping) has a dedicated negative assertion test verifying non-authorized callers get `403`/`404` or masked fields.
- **Git & commits:** Conventional Commits (`feat(map): ...`, `fix(api): ...`, `docs(ux): ...`). Pull requests must pass `npm run typecheck`, `npm run lint`, `npm run build`, `ruff check`, and `pytest`.
