# Deploying Pano on $0 Free Tiers (Cloudflare Workers + Render + Aiven + Backblaze B2)

You can run the full production stack cleanly for **$0/mo** with no credit card required before buying a custom domain:

- **Frontend:** Cloudflare Workers Static Assets (`*.workers.dev`) — configured via [wrangler.jsonc](../wrangler.jsonc) (`not_found_handling: "single-page-application"`; never add `_redirects`).
- **Database:** **Aiven Free PostgreSQL** (`1 GB` RAM / `1 GB` disk, supports `postgis`, `pg_trgm`, `citext`, never expires after 30 days).
- **Backend API:** **Render Free Web Service** (Docker runtime pointing to `backend/`, auto-binds `$PORT`).
- **Images & Map Tiles:** **Backblaze B2** (`10 GB` free storage, free download egress up to `3×` stored volume/month), isolated inside a `pano/` subfolder (`S3_KEY_PREFIX=pano`) so it shares cleanly with an existing portfolio bucket.
- **Email OTP:** Free **SMTP** (e.g. Brevo free SMTP or a dedicated Gmail App Password — no custom DNS domain needed).

---

## 1. Aiven PostgreSQL Setup

1. Create a free **PostgreSQL** service in Aiven.
2. Copy the **Service URI** (`postgres://avnadmin:...@<host>:<port>/defaultdb?sslmode=require`) as-is — [config.py](../backend/app/config.py) automatically normalizes `postgres://` → `postgresql+asyncpg://` and `sslmode=require` → `ssl=require`.

---

## 2. Backblaze B2 Setup (Flyers + `lusaka.pmtiles`)

1. Keep your existing public bucket (or create a dedicated bucket under the same 10 GB free quota) and create an Application Key with Read/Write access (restrictable to prefix `pano/` if desired).
2. Upload your extracted `backend/storage/tiles/lusaka.pmtiles` (`17.08 MB`) to `pano/tiles/lusaka.pmtiles` inside the bucket.
3. Add a B2 CORS rule on the bucket allowing your Cloudflare frontend URL so browser MapLibre byte-range requests succeed:
   ```json
   [
     {
       "corsRuleName": "PanoPMTiles",
       "allowedOrigins": ["https://<your-cloudflare-frontend-url>"],
       "allowedHeaders": ["range"],
       "allowedOperations": ["b2_download_file_by_id", "b2_download_file_by_name"],
       "exposeHeaders": ["accept-ranges", "content-range", "content-length"],
       "maxAgeSeconds": 3600
     }
   ]
   ```

---

## 3. Render Backend Service (`backend/`)

1. New → **Web Service** → connect `Bensonmusonda/Pano`:
   - **Root Directory:** `backend`
   - **Language / Runtime:** `Docker`
   - **Instance Type:** `Free`
2. Add Environment Variables on Render:
   ```env
   ENV=production
   DATABASE_URL=<paste-your-aiven-service-uri>

   # Separate *.workers.dev and *.onrender.com hosts require SameSite=None over HTTPS:
   SESSION_COOKIE_NAME=pano_session
   SESSION_COOKIE_SECURE=true
   SESSION_COOKIE_SAMESITE=none
   SECRET_PEPPER=<generate-64-random-hex-chars>
   DEV_EXPOSE_OTP_HINT=false
   ADMIN_EMAILS=<your-admin-email@example.com>

   CORS_ORIGINS=https://<your-cloudflare-frontend-url>
   PUBLIC_BASE_URL=https://<your-render-service>.onrender.com

   STORAGE_BACKEND=s3
   S3_ENDPOINT_URL=https://s3.<your-b2-region>.backblazeb2.com
   S3_REGION=<your-b2-region>
   S3_ACCESS_KEY_ID=<b2-key-id>
   S3_SECRET_ACCESS_KEY=<b2-application-key>
   S3_BUCKET_NAME=<your-bucket-name>
   S3_PUBLIC_BASE_URL=https://<your-b2-friendly-host>/file/<your-bucket-name>
   S3_KEY_PREFIX=pano

   SMTP_HOST=<smtp-host>
   SMTP_PORT=587
   SMTP_USER=<smtp-user>
   SMTP_PASSWORD=<smtp-password>
   SMTP_USE_TLS=true
   EMAIL_FROM=Pano <your-sender-email>
   ```
3. On boot, [Dockerfile](../backend/Dockerfile) automatically runs `alembic upgrade head` (creating `postgis`, `pg_trgm`, tables, triggers, Lusaka niches, 12 areas, and 10 venues) before starting `uvicorn` on `$PORT`.
4. Optional: in Render Shell, run `uv run python -m scripts.seed_dev_data` once if you want sample Lusaka events pre-loaded.

---

## 4. Cloudflare Frontend Variables

Once Render & Backblaze URLs are known, set these in Cloudflare → Workers (`pano`) → Build/Variables and redeploy:
- `VITE_USE_MOCK_API=false`
- `VITE_ENABLE_DEV_CONTROLS=false`
- `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`
- `VITE_PMTILES_URL=https://<your-b2-friendly-host>/file/<your-bucket-name>/pano/tiles/lusaka.pmtiles`
- `VITE_PMTILES_GLYPHS_URL=https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf`
