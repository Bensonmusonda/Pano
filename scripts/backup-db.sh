#!/usr/bin/env bash
# Daily automated PostgreSQL/PostGIS backup for Pano (SRS §6.2, M1.10).
# Usage on VPS cron (03:00 CAT / 01:00 UTC):
#   BACKUP_PASSPHRASE="..." ./scripts/backup-db.sh
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/pano}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER="${POSTGRES_CONTAINER:-pano-postgis}"
PG_USER="${POSTGRES_USER:-pano}"
PG_DB="${POSTGRES_DB:-pano}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

RAW_DUMP="$BACKUP_DIR/pano-$STAMP.dump"
docker exec "$CONTAINER" pg_dump -U "$PG_USER" -Fc --no-owner --no-acl "$PG_DB" > "$RAW_DUMP"

TARGET_FILE="$RAW_DUMP"
if [[ -n "${BACKUP_PASSPHRASE:-}" ]]; then
  ENC_FILE="$RAW_DUMP.enc"
  openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt \
    -pass "env:BACKUP_PASSPHRASE" -in "$RAW_DUMP" -out "$ENC_FILE"
  rm -f "$RAW_DUMP"
  TARGET_FILE="$ENC_FILE"
fi

# Optional off-site upload to Cloudflare R2 / S3 if AWS CLI + bucket configured
if [[ -n "${R2_BACKUP_BUCKET:-}" && -n "${R2_ENDPOINT_URL:-}" ]] && command -v aws >/dev/null 2>&1; then
  aws s3 cp "$TARGET_FILE" "s3://${R2_BACKUP_BUCKET}/backups/$(basename "$TARGET_FILE")" \
    --endpoint-url "$R2_ENDPOINT_URL"
fi

find "$BACKUP_DIR" -type f -name 'pano-*.dump*' -mtime "+$RETENTION_DAYS" -delete
echo "Backup created: $TARGET_FILE ($(du -h "$TARGET_FILE" | cut -f1))"
