# Deploying Pano Without Buying a Custom Domain ($0 Domain Path)

You can deploy the full production stack (**React PWA + FastAPI + PostGIS + self-hosted `lusaka.pmtiles` + Email OTP**) using **100% free platform subdomains**—no custom `.zm` or `.com` domain needed on Day 1.

---

## 1. Free Hostname Choices (Why Cloudflare Pages > `github.io/Pano/`)

| Layer | Free Subdomain Option | Why |
| --- | --- | --- |
| **Frontend PWA** | **Cloudflare Pages** (`https://pano-lusaka.pages.dev`) | Connects directly to `Bensonmusonda/Pano`, serves at **root `/`** (keeps `/maplibre/...`, `/pwa-*.png`, and `public/_redirects` SPA routes working cleanly without `/Pano/` subpath issues that `username.github.io/Pano/` causes), free global CDN + HTTPS. *(Alternative: Vercel `*.vercel.app`.)* |
| **API, PostGIS & Caddy HTTPS** | **Hetzner Cloud CX22** + free **`<vps-ip>.sslip.io`** or **`<name>.duckdns.org`** | Given a VPS IP (e.g. `203.0.113.10`), **`203-0-113-10.sslip.io`** resolves to your server immediately with zero account setup, and **Caddy 2** automatically gets a trusted **Let's Encrypt HTTPS** certificate. |
| **PMTiles & Flyer Images (optional)** | **Local VPS disk via Caddy** (`STORAGE_BACKEND=local`) **or** free **Cloudflare R2** (`https://pub-<id>.r2.dev`) | With `STORAGE_BACKEND=local`, Caddy serves `/tiles/lusaka.pmtiles` (`HTTP 206` Range) and `/media/*` directly over HTTPS with zero R2 setup. Or enable R2 public `.r2.dev` URL anytime with `$0` egress. |
| **Email OTP Delivery** | **Free SMTP** (Gmail App Password or Brevo free SMTP) | Resend requires owning a DNS domain (`resend.dev` sandbox only emails your own address). Setting `SMTP_HOST` in `backend/.env` sends real 6-digit OTP emails without any custom domain. |

---

## 2. Step-by-Step Deployment

### Step 1 — Push Code to GitHub
```powershell
cd D:\Projects\Pano
git add .
git commit -m "Consolidate Pano docs, M0 Lusaka PMTiles, and full-parity FastAPI/PostGIS backend"
git push origin main
```

### Step 2 — Provision Hetzner VPS (API + PostGIS + Caddy)
On a fresh Ubuntu 24.04 VPS with Docker & Docker Compose installed:
```bash
# Firewall (SSH, HTTP, HTTPS only — Postgres stays bound to 127.0.0.1:5433)
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable

git clone https://github.com/Bensonmusonda/Pano.git /opt/pano
cd /opt/pano
```

Discover your VPS IPv4 address (for example `116.203.10.25` → hostname `116-203-10-25.sslip.io`), or create a free subdomain at DuckDNS.

Create **`/opt/pano/.env`** (used by Docker Compose & Caddy):
```env
POSTGRES_DB=pano
POSTGRES_USER=pano
POSTGRES_PASSWORD=GENERATE_A_LONG_RANDOM_PASSWORD
POSTGRES_HOST_PORT=5433
API_DOMAIN=116-203-10-25.sslip.io
```

Create **`/opt/pano/backend/.env`**:
```env
ENV=production
DATABASE_URL=postgresql+asyncpg://pano:SAME_DB_PASSWORD@db:5432/pano

# Cross-site cookie settings because *.pages.dev and *.sslip.io are different domains:
SESSION_COOKIE_NAME=pano_session
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAMESITE=none
SESSION_TTL_DAYS=30
SECRET_PEPPER=GENERATE_64_HEX_CHARS_HERE
DEV_EXPOSE_OTP_HINT=false
ADMIN_EMAILS=your-real-email@example.com

CORS_ORIGINS=https://pano-lusaka.pages.dev
PUBLIC_BASE_URL=https://116-203-10-25.sslip.io

# Start simple on VPS volume, or switch to r2 later:
STORAGE_BACKEND=local
LOCAL_STORAGE_ROOT=/app/storage

# Real Email OTP without custom domain (e.g. Brevo or Gmail App Password):
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-sender@gmail.com
SMTP_PASSWORD=your-16-char-app-password
SMTP_USE_TLS=true
EMAIL_FROM=Pano <your-sender@gmail.com>
```

Upload or generate `lusaka.pmtiles` into `/opt/pano/backend/storage/tiles/lusaka.pmtiles`, then boot the full stack (`db` + `api` + automatic `alembic upgrade head` + `caddy` HTTPS):
```bash
docker compose --profile prod up -d --build
```
Verify:
```bash
curl -fsS https://116-203-10-25.sslip.io/api/v1/health
curl -sI -H "Range: bytes=0-511" https://116-203-10-25.sslip.io/tiles/lusaka.pmtiles
```

### Step 3 — Deploy Frontend on Cloudflare Pages
1. Open Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → select `Bensonmusonda/Pano`.
2. Build settings:
   - **Build command:** `bun run build` *(or `npm run build`)*
   - **Build output directory:** `dist`
3. Environment variables (Production):
   - `VITE_APP_NAME=Pano`
   - `VITE_USE_MOCK_API=false`
   - `VITE_ENABLE_DEV_CONTROLS=false`
   - `VITE_API_BASE_URL=https://116-203-10-25.sslip.io/api/v1`
   - `VITE_PMTILES_URL=https://116-203-10-25.sslip.io/tiles/lusaka.pmtiles`
   - `VITE_PMTILES_GLYPHS_URL=https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf`
   - `VITE_DEFAULT_NICHE_SLUG=lusaka-makers-tech`
   - `VITE_MAP_DEFAULT_LAT=-15.4167`
   - `VITE_MAP_DEFAULT_LNG=28.2833`
   - `VITE_MAP_DEFAULT_ZOOM=12.2`
4. Deploy → confirm your Pages URL (e.g. `https://pano-lusaka.pages.dev`) matches `CORS_ORIGINS` in `backend/.env`.

### Step 4 — Automated Daily Backups & Restore Drill (M1.10)
```bash
chmod +x /opt/pano/scripts/backup-db.sh /opt/pano/scripts/restore-db.sh
BACKUP_PASSPHRASE="your-backup-passphrase" /opt/pano/scripts/backup-db.sh
BACKUP_PASSPHRASE="your-backup-passphrase" /opt/pano/scripts/restore-db.sh /var/backups/pano/pano-*.dump.enc
```
Add daily 03:00 CAT cron (`0 1 * * *` UTC) via `crontab -e`.

---

## 3. Upgrading to a Custom Domain Later (Zero Code Changes)
When you purchase a domain later (e.g. `pano.zm`):
1. Point `pano.zm` → Cloudflare Pages, `api.pano.zm` → Hetzner VPS IP, and optionally `media.pano.zm` → R2.
2. Update `API_DOMAIN=api.pano.zm`, `CORS_ORIGINS=https://pano.zm`, `SESSION_COOKIE_SAMESITE=lax`, and swap `RESEND_API_KEY` if desired.
3. Update `VITE_API_BASE_URL` / `VITE_PMTILES_URL` in Cloudflare Pages and redeploy.
