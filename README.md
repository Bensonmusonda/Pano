# Pano — Local Events Map Platform (Lusaka, Zambia)

Calm, mobile-first PWA for discovering and hosting local gatherings on a self-hosted map of Lusaka—built around landmarks, low data budgets, and configuration-driven niches.

---

## Stack

- **Frontend:** React 19 + Vite 8 + TypeScript + `@tanstack/react-query` + `maplibre-gl` + `pmtiles` + `@protomaps/basemaps`
- **Backend:** Python 3.12+ + FastAPI + SQLAlchemy 2 (async) + GeoAlchemy2 + Alembic + Pillow (`uv`)
- **Database:** PostgreSQL 16 + PostGIS 3.4 + `pg_trgm` (Docker Compose)
- **Tiles & Media:** Self-hosted `lusaka.pmtiles` (`~17 MB`, HTTP 206 Range Requests) + two-stage EXIF-stripped WebP images (`STORAGE_BACKEND=local` in dev, Cloudflare R2 in production)

---

## Quick Start (Local Live Stack)

### 1. Start PostGIS & Run Migrations

```powershell
docker compose up -d db
uv sync --project backend
uv run --project backend alembic -c backend/alembic.ini upgrade head
uv run --project backend python -m scripts.seed_dev_data
```

*(Note: `docker-compose.yml` maps PostGIS to `127.0.0.1:5433` by default so it never collides with a local Windows PostgreSQL service on `5432`.)*

### 2. Extract Self-Hosted Lusaka Vector Tiles (`lusaka.pmtiles`)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/extract-lusaka-pmtiles.ps1
```

### 3. Run FastAPI Backend (`http://localhost:8000`)

```powershell
cd backend
uv run uvicorn app.main:app --reload --port 8000
```

- OpenAPI Swagger UI: `http://localhost:8000/api/docs`
- Health & PostGIS check: `http://localhost:8000/api/v1/health`
- Local PMTiles byte-range endpoint: `http://localhost:8000/tiles/lusaka.pmtiles`

### 4. Run Frontend (`http://localhost:3000`)

```powershell
bun install
bun run dev
```

- Set `VITE_USE_MOCK_API=false` in `.env.local` for live FastAPI + PostGIS, or `VITE_USE_MOCK_API=true` for standalone client-only mock mode.
- Demo Admin account (seeded by `seed_dev_data.py`): `admin@pano.zm` (password: `pano-admin-2026`, or use Email OTP—code is logged in the FastAPI terminal in development).

---

## Verification & Tests

```powershell
# Backend automated test suite (tiles HTTP 206, EXIF/GPS strip, fuzzy/landmark search, 50k PostGIS benchmark, RBAC)
uv run --project backend pytest backend/tests -v

# Frontend TypeScript & production bundle check
bun run typecheck
bun run build
```

---

## Documentation

All architecture, data model, API, UX, and design system specs live under [`docs/`](./docs):

- [`docs/system-design.md`](./docs/system-design.md) — Architecture, flows & key engineering decisions
- [`docs/tech-stack.md`](./docs/tech-stack.md) — Stack justification & 10k-MAU cost model
- [`docs/schema.sql`](./docs/schema.sql) — Canonical PostgreSQL 16 / PostGIS 3.4 DDL & Lusaka seed data
- [`docs/api.md`](./docs/api.md) & [`docs/openapi.yaml`](./docs/openapi.yaml) — REST contract
- [`docs/frontend-architecture.md`](./docs/frontend-architecture.md) — `src/api/` boundary & state rules
- [`docs/design-system.md`](./docs/design-system.md), [`docs/design-tokens.css`](./docs/design-tokens.css), [`docs/design-tokens.json`](./docs/design-tokens.json) — Vibrant Yellow + 3×10 Appearance system
- [`docs/ux-spec.md`](./docs/ux-spec.md) — Screen inventory, bottom-sheet sync & user flows
- [`docs/lusaka-osm-audit.md`](./docs/lusaka-osm-audit.md) — M0 Lusaka neighborhood & venue OSM audit
- [`docs/build-plan.md`](./docs/build-plan.md) — Milestone M0 & M1 checklist and handoff guide
