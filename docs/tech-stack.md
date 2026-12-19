# Tech Stack Specification

**Project:** Local Events Map Platform (working codename: **Pano**, configured via `VITE_APP_NAME` and database `niches.hero_copy`)  
**Market:** Lusaka, Zambia (mobile-first PWA, mid-range Android, variable 3G/4G)  
**Profile:** Solo developer (strong in HTML/CSS/JS, experienced with Python backends and Flutter)  
**Status:** Design specification (v1 baseline)

---

## 1. Recommended Production Stack

| Layer | Choice | Version / Spec | Role & Rationale |
| --- | --- | --- | --- |
| **Frontend** | **React + Vite + TypeScript (PWA)** | React 18/19, Vite 6, TS 5, `react-router-dom`, `@tanstack/react-query`, `maplibre-gl`, `pmtiles`, `lucide-react`, `vite-plugin-pwa` | Matches what Google AI Studio exports directly, so zero rewrite is needed on handoff. Compiles to a small static bundle ideal for mid-range Android devices. Styling consumes `design-tokens.css` custom properties. |
| **Backend** | **Python + FastAPI** | Python 3.12, FastAPI, SQLAlchemy 2.0, GeoAlchemy2, Alembic, Pydantic v2, `Pillow`, `pwdlib[argon2]`, `httpx`, `boto3` (S3-compatible) | Aligns with the solo developer's Python experience. Fast, async-capable, auto-generates OpenAPI 3.1 schemas, and handles image re-encoding (`Pillow`), spatial serialization, and strict privacy stripping cleanly in one codebase. |
| **Database** | **PostgreSQL + PostGIS** | PostgreSQL 16, PostGIS 3.4, `pg_trgm`, `citext`, `pgcrypto` | Required by SRS §2.4 and §4. `geography(Point, 4326)` with `GIST` indexes handles radius and bounding-box queries well under 500 ms at 50k+ rows. `pg_trgm` + `simple` `tsvector` handle fuzzy Lusaka landmark and venue search with no separate search cluster. |
| **Auth** | **First-Party Session Auth** | `HttpOnly`, `Secure`, `SameSite=Lax` cookies backed by `auth_sessions` table + Argon2id passwords + 6-digit Email OTP via **Resend** (optional Google OAuth in M1/M2) | Zero per-MAU vendor pricing, full control over account deletion (`FR-ACC-4`), session revocation on suspension (`FR-MOD-3`), and future Zambian phone/SMS OTP expansion via the existing nullable `phone_e164` column. |
| **File & Image Storage** | **Cloudflare R2** | S3-compatible bucket, public CDN custom domain (`media.<domain>`), immutable `Cache-Control` headers | Zero egress fees (critical for poster-forward mobile browsing). Stores server-re-encoded WebP variants (`cover_1200w.webp`, `thumb_480w.webp`, `avatar_256w.webp`). Portable to any S3-compatible host (Backblaze B2, MinIO, AWS S3) per SRS §6.7. |
| **Hosting (Frontend + API/DB)** | **Cloudflare Pages + Single Hetzner Cloud VPS** | Frontend static CDN on Cloudflare Pages; API, PostgreSQL/PostGIS, and **Caddy 2** reverse proxy in Docker Compose on Hetzner CX22 (2 vCPU / 4 GB RAM, `nbg1` or `fsn1`) | Boring, predictable fixed bill. Caddy provides automatic HTTPS, HTTP/3, and zstd/gzip compression. Automated daily `pg_dump` backups encrypted and pushed to R2 with tested restores (SRS §6.2). |
| **Map Tile Hosting** | **Self-Hosted PMTiles on Cloudflare R2** | Single `lusaka.pmtiles` (~8–14 MB, zooms 0–15 metro / Zambia base 0–11) served via HTTP Range Requests behind Cloudflare Cache Rules | Zero per-tile or per-map-load vendor fees (SRS §2.4, §6.8). Cloudflare caches byte ranges at the Johannesburg/edge POPs where routed, keeping latency low without managing a tile server. |

---

## 2. Comparison With Realistic Alternative

**Alternative evaluated:** **Supabase (Managed Auth + Postgres/PostGIS + Storage) + Next.js (App Router) on Vercel**.

| Criterion | Recommended: React/Vite + FastAPI + PostGIS on Hetzner + R2 | Alternative: Next.js (Vercel) + Supabase BaaS |
| --- | --- | --- |
| **Launch Monthly Cost** | **~$6–$7/mo** (Hetzner CX22 ~$5 + domain ~$1.50 amortized; Cloudflare Pages/R2/Resend free tiers). | **$0–$2/mo** at hobby scale (free tiers only), **jumps to ~$45/mo** once commercial/no-pause limits trigger (Vercel Pro $20 + Supabase Pro $25; free Supabase projects pause after 7 days of inactivity). |
| **~10,000 MAU Monthly Cost** | **~$20–$43/mo** (Hetzner CPX31 ~$16 + R2 ~$2 + email ~$2–$20 + domain ~$2). Predictable flat curve. | **~$55–$110+/mo** (Supabase Pro $25 + compute/egress overages + Vercel Pro $20 + image optimization / bandwidth overages + email). Image egress hurts poster-heavy feeds. |
| **Solo-Dev Complexity** | **Low–Medium.** Uses Python (already known) and standard Docker Compose. One-time server setup (Caddy + backups), then simple `git pull && docker compose up -d --build`. Fewer vendor abstractions to debug. | **Low at Day 1, Medium–High at scale.** Fast initial scaffolding, but PostGIS queries, server-side `Pillow` image re-encoding/EXIF stripping, spatial privacy masking (`FR-EVT-7`), and rate limiting require awkward splits across Edge Functions, RLS policies, and Postgres RPCs. |
| **Performance on Low-End Android (3G/4G)** | **Strong.** Static Vite SPA sends a small JS shell (~80–90 KB gzipped before lazy MapLibre chunk), no SSR hydration overhead on CPU-constrained phones, R2 serves tiny WebP flyers with `$0` egress, and browser talks directly to Cloudflare edge for PMTiles ranges. | **Moderate.** Next.js App Router ships larger hydration payloads and server-component streaming overhead that can stall on mid-range Android CPUs over flaky 3G. Free Supabase cold/paused states break reliability (SRS §6.2). |
| **Spatial Privacy & Moderation Control** | **Strong.** FastAPI owns every serializer: exact coordinates and `landmark_hint` for private events can never leak via an accidental PostgREST column exposure or miswritten RLS policy. | **Moderate (higher foot-gun risk).** Auto-generated PostgREST APIs expose table columns unless RLS + views are tightly maintained. Re-encoding images with EXIF GPS removal needs a separate worker or paid transform. |
| **Vendor Lock-In / Portability (SRS §6.7)** | **Very Low.** Standard Postgres/PostGIS container, standard Python API, S3-compatible object storage, standard PMTiles file. Can migrate VPS provider in under 2 hours. | **Medium–High.** Coupled to Supabase Auth schemas, Storage APIs, RLS idioms, and Vercel runtime features. |
| **Google AI Studio Handoff** | **Seamless.** AI Studio build mode outputs a Vite + React + TypeScript app directly—no conversion to Next.js App Router needed. | **Friction-heavy.** Requires porting AI Studio's Vite SPA into Next.js App Router, splitting client/server components, and rewriting data fetching. |

---

## 3. Why We Keep Google AI Studio's React + Vite + TypeScript Frontend

Google AI Studio's build mode generates a standard client-side **React + Vite + TypeScript** SPA. Keeping it as the production frontend is the right engineering call:

1. **Zero rewrite tax:** The repository pushed from AI Studio to GitHub becomes the production root directory. When cloned locally, we add `backend/`, `docker-compose.yml`, and `Caddyfile` alongside it without moving a single frontend file.
2. **Fits a map-centric app:** Interactive MapLibre GL JS canvases, PMTiles range requests, draggable bottom sheets, and offline PWA caching are inherently client-side. Server-Side Rendering (SSR) adds complexity and CPU hydration cost without helping an authenticated map-first utility app. (For social link previews on `/events/:id` later, Caddy can proxy crawler user agents to a tiny FastAPI Open Graph HTML route—no full SSR framework required.)
3. **Predictable performance budget:** Vite code-splits heavy routes (`/admin`, `/wishes`, `/events/new`) and the `maplibre-gl` chunk cleanly, keeping initial shell parsing fast on mid-range Android devices.
4. **Solo-dev maintainability:** Clean separation between TypeScript UI (`src/`), strict API boundary (`src/api/`), and Python domain logic (`backend/`) keeps cognitive load low.

*(Note: If AI Studio generates Tailwind utility classes, Tailwind must be mapped to consume our CSS custom properties in `src/styles/design-tokens.css` rather than inline hex literals or default Tailwind palette colors.)*

---

## 4. Monthly Cost Estimate

Prices are approximate USD planning figures (excluding Lusaka local VAT/FX variations).

### Launch Stage (0 – ~1,000 MAU, ~500 Events, Soft Launch in One Niche)

| Item | Service / Tier | Monthly Cost | Notes |
| --- | --- | --- | --- |
| App & Database VPS | Hetzner Cloud CX22 (2 vCPU, 4 GB RAM, 40 GB NVMe, 20 TB traffic) | ~$4.80 | Runs FastAPI, PostgreSQL 16 + PostGIS, Caddy 2 via Docker Compose. EU (`fsn1`/`nbg1`) gives reliable latency to Zambia at a fraction of African cloud VPS pricing. |
| Frontend Hosting | Cloudflare Pages (Free) | $0.00 | Unlimited static requests/bandwidth, global CDN, preview deploys from GitHub. |
| Object Storage (Flyers + PMTiles) | Cloudflare R2 (Free tier: 10 GB storage, 1M Class A, 10M Class B ops, $0 egress) | $0.00 | `lusaka.pmtiles` (~12 MB) + early event flyers (~150 MB) + daily DB backups (~100 MB) sit well below 10 GB. |
| Transactional Email (OTP / Reset) | Resend (Free tier: 3,000 emails/mo, 100/day) | $0.00 | Ample for early email OTP sign-ins and moderation notices. |
| Domain & DNS | Standard `.com` / `.app` / `.zm` domain via Cloudflare Registrar | ~$1.50 | Amortized annual registration (~$10–$18/yr; `.co.zm`/`.zm` may run higher locally). |
| Error Monitoring & Uptime | Sentry Developer (Free) + UptimeRobot/Healthchecks (Free) | $0.00 | Crash reports + 5-min `/api/v1/health` ping + backup dead-man's switch. |
| Map Tiles | Self-hosted `lusaka.pmtiles` from OpenStreetMap | $0.00 | No paid map API keys. |
| **Total (Launch)** | | **~$6.30 / mo** | Predictable fixed floor. |

### Growth Stage (~10,000 MAU, ~5,000 Active Events/Yr, Multiple Niches)

Assumptions: ~10k MAU (~30k–60k sessions/mo), ~15 GB flyer images + ~2 GB backups in R2, ~15k–25k transactional emails/mo (OTPs + M3/M4 organizer/wish notifications), occasional peak bursts on weekend evenings.

| Item | Service / Tier | Monthly Cost | Notes |
| --- | --- | --- | --- |
| App & Database VPS | Hetzner Cloud CPX31 (4 vCPU, 8 GB RAM, 160 GB NVMe, 20 TB traffic) | ~$16.00 | Comfortable headroom for PostGIS shared buffers, concurrent Gunicorn/Uvicorn workers, and Pillow image compression bursts. |
| Off-site Backups (automated) | Hetzner Backup add-on (20%) + R2 encrypted `pg_dump` | ~$3.20 | Belt-and-braces disaster recovery (optional if R2 dumps suffice). |
| Frontend Hosting | Cloudflare Pages (Free) | $0.00 | Static Vite builds remain free at this scale. |
| Object Storage & Tiles | Cloudflare R2 (~18 GB storage, ~12M Class B cached heavily at edge, $0 egress) | ~$1.50–$2.50 | Most PMTiles range requests hit Cloudflare Cache Rules without hitting R2 Class B ops. |
| Transactional Email | AWS SES (~$0.10/1k = ~$2) **or** Resend Pro ($20 for 50k/mo) | ~$2.00–$20.00 | Start on Resend Pro for simplicity ($20) or switch SMTP/API to AWS SES (~$2) to keep bills minimal. |
| Domain & Monitoring | Domain + Free/Indie Sentry | ~$1.50 | Still fits comfortably on free monitoring tiers. |
| SMS / WhatsApp OTP *(optional future)* | Not included in base (disabled by default) | $0.00 *(+$150–$600 if enabled)* | Zambian SMS costs ~$0.06–$0.18/SMS; see `system-design.md` §3.1 before enabling. |
| **Total (~10,000 MAU)** | | **~$24–$43 / mo** | Roughly **$24/mo** with AWS SES or **$42/mo** with Resend Pro. |

---

## 5. Portability & Exit Path

If the platform grows past ~50,000 MAU or needs lower regional round-trip latency inside Southern Africa:
- **Tiles & images:** Already standard S3-compatible objects; copy `lusaka.pmtiles` and media buckets with `rclone` to any regional CDN/storage provider.
- **Database:** Standard PostgreSQL 16 + PostGIS dump moves cleanly to a managed Postgres instance or a South African VPS region (`af-south-1` / Johannesburg) with zero application changes.
- **API:** Stateless Docker container behind any reverse proxy; scale horizontally behind a load balancer once sessions/rate-limits remain in Postgres (or optionally Redis at that scale).
