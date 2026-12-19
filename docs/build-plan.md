# Build Plan (M0 & M1) and Prototype Handoff Guide

**Scope:** Detailed execution steps with checkable acceptance criteria for **M0 (Proof of Map)** and **M1 (Core Events)** only, matching the Project Tracker (`M0 = 4 requirements`, `M1 = 18 requirements`). Also documents the clean boundary between the **Google AI Studio prototype** and the **production FastAPI/PostGIS stack**.

---

## 1. Milestone M0 — Proof of Map

Covers Tracker IDs: `SET-1`, `SET-2`, `SET-3`, `SET-4`.

| Step | Task | Checkable Acceptance Criteria |
| --- | --- | --- |
| **M0.1** | **Extract Lusaka PMTiles archive (`SET-1`)**<br>Run `scripts/extract-lusaka-pmtiles.sh` (`pmtiles extract` over bbox `28.05,-15.65,28.60,-15.20`, `maxzoom=15`) from a current Protomaps/OSM build to produce `lusaka.pmtiles`. | - [ ] `lusaka.pmtiles` exists locally and file size is under `20 MB` (target `8–14 MB`).<br>- [ ] `pmtiles show lusaka.pmtiles` reports valid header, bounds covering Lusaka metro, and max zoom `15`.<br>- [ ] Zero dependency on paid tile API keys. |
| **M0.2** | **Host PMTiles with HTTP Range Requests (`SET-2`)**<br>Create Cloudflare R2 bucket, upload `lusaka.pmtiles` under `tiles/lusaka.pmtiles`, attach custom CDN domain (`media.<domain>`), configure CORS (`GET, HEAD`, expose `Content-Range`, `Content-Length`, `Accept-Ranges`), and add a Cloudflare Cache Rule for `/tiles/*`. | - [ ] `curl -sI -H "Range: bytes=0-511" https://media.<domain>/tiles/lusaka.pmtiles` returns `HTTP/2 206 Partial Content`, `Accept-Ranges: bytes`, and `Content-Range: bytes 0-511/...`.<br>- [ ] CORS header allows browser origin (`localhost:5173` and Cloudflare Pages domain).<br>- [ ] Second identical range request reports Cloudflare cache hit (`cf-cache-status: HIT`). |
| **M0.3** | **Prototype shell + MapLibre Lusaka map (`SET-3`)**<br>Complete Google AI Studio Stage 1 (`01-map-and-pins.md`), push to GitHub, clone locally, configure `.env.local` with `VITE_PMTILES_URL`, and confirm clickable Lusaka pins render over self-hosted tiles. | - [ ] Map opens centered on Lusaka (`-15.4167, 28.2833`, zoom `12.2`) showing roads, parks, and neighborhood labels from self-hosted PMTiles.<br>- [ ] Zero network requests to Google Maps, Mapbox, or MapTiler.<br>- [ ] Tapping hardcoded sample pins highlights the active pin and displays a compact peek card.<br>- [ ] Both light (`#F2EFE9`) and dark (`#1B1F1D`) map styles render cleanly. |
| **M0.4** | **Audit Lusaka OSM label & landmark coverage (`SET-4`)**<br>Inspect 12 key Lusaka neighborhoods (Kabulonga, Woodlands, Longacres, Rhodes Park, Roma, Mass Media, Olympia, Northmead, CBD, Showgrounds, Ibex Hill, UNZA) and major anchor landmarks on the rendered tiles. | - [ ] Documented checklist records missing roads/POI names across all 12 areas.<br>- [ ] At least 3 notable OSM omissions (if found) are noted for OpenStreetMap edits.<br>- [ ] Seed `areas` and `venues` coordinates in `docs/schema.sql` are visually verified against real road geometry (no pins landing in lakes or fields). |
| **M0.5** | **Mid-range Android & 3G smoke test**<br>Test deployed Cloudflare Pages preview build on a physical mid-range Android phone (or Chrome DevTools 4× CPU slowdown + Slow 4G/Fast 3G) over mobile data. | - [ ] Initial map tiles paint interactively under ~3–4 s on mobile data.<br>- [ ] Pinch-zoom and pan run smoothly without WebGL crashes or blank tile flashes.<br>- [ ] Total bytes downloaded on initial map view recorded (baseline target `< 1.5 MB` including tiles + shell). |

---

## 2. Milestone M1 — Core Events (Closed Alpha)

Covers all **18 M1 requirements** from the Project Tracker:
`FR-ACC-1`, `FR-ACC-2`, `FR-EVT-1`, `FR-EVT-2`, `FR-EVT-3`, `FR-EVT-4`, `FR-EVT-8`, `FR-MAP-1`, `FR-MAP-2`, `FR-MAP-3`, `FR-MAP-4`, `FR-DIS-1`, `FR-DIS-2`, `FR-DIS-3`, `FR-TAG-1`, `FR-TAG-2`, `FR-DIR-1`, `FR-ADM-1`.

| Step | Task | Tracker IDs | Checkable Acceptance Criteria |
| --- | --- | --- | --- |
| **M1.1** | **Frontend design system & `src/api/` mock foundation**<br>Complete AI Studio Stages 1–4 (tokens, layout, mock layer, map, browse/detail, create wizard, auth/profile/settings/admin preview). Push to GitHub and clone locally. | `FR-MAP-1` (UI shell) | - [ ] `src/styles/design-tokens.css` matches `docs/design-tokens.css` verbatim.<br>- [ ] `npm run lint` passes ESLint ban on `fetch` and mock imports inside components.<br>- [ ] `npm run typecheck && npm run build` succeed with zero TypeScript errors.<br>- [ ] All screens pass the 12-item Design Checklist in `docs/design-system.md`. |
| **M1.2** | **Backend scaffold, PostGIS database & seed migration**<br>Set up `/backend` (FastAPI + SQLAlchemy 2 + GeoAlchemy2 + Alembic + `docker-compose.yml`). Convert `docs/schema.sql` into initial Alembic migration with Lusaka niche, 8 tags, disabled second niche, 12 areas, and 10 venues. | `FR-TAG-1`, `FR-TAG-2`, `FR-DIS-3` | - [ ] `docker compose up -d db api` boots cleanly; `GET /api/v1/health` returns `{"status":"ok","db":"ok"}`.<br>- [ ] `alembic upgrade head` runs cleanly from empty DB and is idempotent across downgrade/re-upgrade.<br>- [ ] Spatial `GIST`, `GIN` (`tsvector` + `pg_trgm`), and `CHECK` constraints verified via `\d+ events`. |
| **M1.3** | **Config, tags, areas & venues read APIs**<br>Implement `GET /config`, `GET /tags`, `GET /areas`, and `GET /venues` using `pg_trgm` fuzzy matching and `simple` `tsvector`. | `FR-DIS-3`, `FR-MAP-3`, `FR-TAG-2` | - [ ] `GET /api/v1/config` returns active niche (`lusaka-makers-tech`) and its 8 active tags; disabled niche is excluded from default.<br>- [ ] `GET /api/v1/areas?q=kabuloga` (typo) returns `Kabulonga`.<br>- [ ] `GET /api/v1/venues?q=bongo` returns `BongoHive Consult` with `landmarkHint`. |
| **M1.4** | **Accounts, auth sessions & user profile**<br>Implement `auth_sessions` cookie auth, Argon2id hashing, 6-digit Email OTP (Resend in prod; console log in dev), `register`, `login`, `logout`, `GET /me`, `PATCH /me`, and `GET /users/{id}`. | `FR-ACC-1`, `FR-ACC-2` | - [ ] Sign up & sign in via Email OTP and Email/Password both set `HttpOnly; Secure; SameSite=Lax` cookie.<br>- [ ] Invalid OTP increments attempts and locks after 5 tries; OTP send rate-limited.<br>- [ ] Updating display name, bio, avatar, and theme persists across reloads.<br>- [ ] Logout revokes session server-side (`GET /me` immediately returns `401`). |
| **M1.5** | **Image upload & two-stage WebP compression pipeline**<br>Implement `POST /uploads/media` (Pillow magic-byte check, `exif_transpose`, strip all EXIF/GPS, generate `1200w` cover + `480w` thumb WebP, upload to R2) + client Canvas pre-compression. | `FR-EVT-1` | - [ ] Uploading a 4 MB phone photo compresses client-side before sending and stores cover `<= 180 KB` and thumb `<= 45 KB` WebP in R2.<br>- [ ] Uploading SVG, HTML renamed to `.jpg`, or file `> 5 MB` returns `400`/`413`.<br>- [ ] Automated test confirms zero EXIF/GPS bytes remain in output WebP. |
| **M1.6** | **Events spatial query API & automated PostGIS tests**<br>Implement `GET /events` (bbox, radius, niche, tags, `today` / `this_weekend` / `upcoming` / `custom` in `Africa/Lusaka`, hybrid landmark/venue search, `ends_at > now()` default cutoff) + `GET /events/{id}`. | `FR-DIS-1`, `FR-DIS-2`, `FR-EVT-8` | - [ ] Searching `"EastPark"` or `"opposite Manda Hill"` matches by venue and `landmark_hint`.<br>- [ ] Past events (`ends_at < now()`) are excluded by default and included when `includePast=true`.<br>- [ ] `pytest` benchmark with 50,000 synthetic Lusaka points confirms `GET /events` bbox query returns in `< 500 ms` (SRS §6.1).<br>- [ ] Spatial `test_spatial_queries.py` passes in CI. |
| **M1.7** | **Events write API & owner permissions**<br>Implement `POST /events`, `PATCH /events/{id}`, `POST /events/{id}/cancel`, and `DELETE /events/{id}` with validation (`landmark_hint` required, `ends_at > starts_at`, valid niche tags) and basic IP/user throttle. | `FR-EVT-1`, `FR-EVT-2`, `FR-EVT-3`, `FR-EVT-4` | - [ ] Non-authenticated `POST /events` returns `401`.<br>- [ ] Editing/cancelling/deleting another user's event returns `403`.<br>- [ ] Cancelled event disappears from `GET /events` default browse but `GET /events/{id}` returns `status: "cancelled"`.<br>- [ ] Soft-deleted event returns `404` publicly.<br>- [ ] Permission test suite passes all negative assertions. |
| **M1.8** | **Admin niche & tag configuration API + `/admin` UI**<br>Implement `POST/PATCH /admin/niches` and `POST/PATCH /admin/tags` restricted to `role === 'admin'`, wired to `/admin`. | `FR-ADM-1`, `FR-TAG-1`, `FR-TAG-2` | - [ ] Non-admin receives `403` on all `/admin/*` endpoints.<br>- [ ] Adding a tag or toggling `lusaka-weekend-markets` enabled updates `GET /config` and the Explore Filter Sheet immediately with **zero code deploy**. |
| **M1.9** | **Wire frontend to live backend + map/list/directions QA**<br>Set `VITE_USE_MOCK_API=false` and `VITE_API_BASE_URL` in `.env.local`. End-to-end verify every M1 flow: browse, sync pin-to-card, clustering, recenter/area jump, filter sheet, search, event detail, directions deep-links, 3-step create event (< 2 min). | `FR-MAP-1`, `FR-MAP-2`, `FR-MAP-3`, `FR-MAP-4`, `FR-DIR-1` | - [ ] Zero component edits required when flipping `VITE_USE_MOCK_API=false`.<br>- [ ] Clusters collapse smoothly below zoom 13; tapping a card highlights its pin and pans gently.<br>- [ ] Geolocation permission prompt triggers **only** on tapping "Near me".<br>- [ ] "Get directions" opens Google Maps destination link with exact `{lat},{lng}`.<br>- [ ] Fresh organizer publishes an event with pin drop + landmark hint in under 2 minutes (SRS §6.6). |
| **M1.10** | **Production deploy, PWA offline & performance budget**<br>Deploy FastAPI + Postgres + Caddy on Hetzner CX22, frontend on Cloudflare Pages, configure daily encrypted R2 `pg_dump` backup + restore test, and audit Workbox offline fallback + bundle size. | NFR §6.1, §6.2, §6.3 | - [ ] HTTPS active on API and frontend; security headers verified.<br>- [ ] Offline mode serves cached app shell + last-fetched events snapshot with honest timestamp banner.<br>- [ ] Initial app shell JS `<= 90 KB` gzipped (MapLibre loaded lazily).<br>- [ ] First meaningful paint `< 3 s` on mid-range Android / throttled 3G/4G profile.<br>- [ ] One test backup successfully restored into a throwaway Postgres container. |

---

## 3. Prototype Stack vs Production Stack (Google AI Studio Handoff Note)

Google AI Studio's build mode runs **client-side browser code only** inside a sandboxed preview. It cannot run Docker, Python/FastAPI, PostgreSQL/PostGIS, or private R2 credentials. Keep the prototype and production stacks strictly separated so nothing temporary leaks into production.

| Concern | Google AI Studio Prototype | Production Stack (Added in Antigravity) |
| --- | --- | --- |
| **Frontend framework** | React + Vite + TypeScript + `react-router-dom` + `@tanstack/react-query` + `lucide-react` | **Identical** — hosted on Cloudflare Pages (no rewrite). |
| **Styling & tokens** | `src/styles/design-tokens.css` (copied from master prompt) | **Identical** (`design-tokens.css` untouched). |
| **Map rendering & tiles** | `maplibre-gl` with key-free **OpenFreeMap** vector fallback restyled in our warm pastel hexes (`VITE_PMTILES_URL` blank) | `maplibre-gl` + `pmtiles` fetching self-hosted `lusaka.pmtiles` from Cloudflare R2 via HTTP Range Requests. |
| **Database & geospatial queries** | **Mocked** in `src/api/mocks/mockStore.ts` using `localStorage` arrays + JS bounding-box / date / substring filtering | **Replaced** by PostgreSQL 16 + PostGIS 3.4 + `pg_trgm` (`ST_Intersects`, `ST_DWithin`, weighted `simple` `tsvector`). |
| **Backend API** | **Mocked** via `src/api/mocks/handlers.ts` when `VITE_USE_MOCK_API=true` (200 ms simulated latency) | **Replaced** by Python 3.12 + FastAPI running in Docker Compose behind Caddy 2. |
| **Authentication** | **Mocked** Email OTP accepts code `123456` and stores demo user session in `localStorage` (plus a demo admin email toggle for testing `/admin`) | **Replaced** by real `HttpOnly` cookie sessions (`auth_sessions`), Argon2id hashing, and Resend transactional Email OTP. |
| **Image upload & storage** | **Mocked** client Canvas compression returning a temporary `data:` / Object URL (persisted small thumbnail preview only) | **Replaced** by `POST /api/v1/uploads/media` -> Pillow validation, EXIF/GPS strip, `1200w`/`480w` WebP uploaded to Cloudflare R2. |
| **Moderation & rate limiting** | **Mocked** UI state in `mockStore.ts` (reports appear in `/admin`, blocks filter mock feed) | **Replaced** by real `rate_limit_buckets`, `blocks` SQL joins, 3-report auto-quarantine, and admin RBAC endpoints. |
| **Offline / PWA** | Optional dev toggle in `/settings` to simulate offline banner over mock data | **Replaced** by `vite-plugin-pwa` Workbox Service Worker + IndexedDB snapshot + 15 MB tile LRU cache. |

### Exact Handoff Checklist (AI Studio → GitHub → Antigravity)
1. Generate Stages 1–4 in Google AI Studio following `docs/ai-studio/00-master-prompt.md` and stage prompts `01`–`04`.
2. Push the AI Studio workspace to GitHub and clone it locally in Antigravity.
3. Verify the root folder contains `package.json`, `vite.config.ts`, `index.html`, and `src/api/`. Copy our `docs/` folder into the repo root if not already present.
4. Add `backend/`, `docker-compose.yml`, `Caddyfile`, and `scripts/` without moving `src/`.
5. Copy `.env.example` → `.env.local`, set `VITE_USE_MOCK_API=false`, `VITE_API_BASE_URL=http://localhost:8000/api/v1`, `VITE_PMTILES_URL=https://media.<domain>/tiles/lusaka.pmtiles`, and `VITE_ENABLE_DEV_CONTROLS=false` for production builds.
6. Verify every `src/api/*.ts` function works seamlessly against live FastAPI endpoints with **zero changes** to `src/components/` or `src/pages/`.
7. Optionally exclude `src/api/mocks/` from production bundles via dynamic import when `VITE_USE_MOCK_API === 'false'` so zero mock seed strings ship to end users.


---

## Handoff Note — Undocumented AI Studio Changes (2026-12-19)

The user made additional refinements directly in Google AI Studio that were not captured in `docs/ai-studio/` prompts.

- **Default rule on import:** Treat the imported AI Studio frontend (`src/`) as the **visual and UX baseline**—do **not** overwrite or revert undocumented UI/UX changes to match older docs.
- **When replacement is okay:** If an imported change blocks backend integration, breaks security/privacy/accessibility rules, or can be implemented meaningfully better, it may be refactored or replaced—call out the change and rationale clearly so nothing disappears silently.
