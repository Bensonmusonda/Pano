#!/usr/bin/env bash
# Restore drill script for verifying Pano Postgres backups (M1.10).
# Usage:
#   ./scripts/restore-db.sh /var/backups/pano/pano-20261219T010000Z.dump[.enc] [target_db]
set -euo pipefail

DUMP_FILE="${1:?Pass path to .dump or .dump.enc file}"
TARGET_DB="${2:-pano_restore_test}"
CONTAINER="${POSTGRES_CONTAINER:-pano-postgis}"
PG_USER="${POSTGRES_USER:-pano}"

WORK_DUMP="$DUMP_FILE"
TMP_CLEANUP=""
if [[ "$DUMP_FILE" == *.enc ]]; then
  : "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE to decrypt .enc backup}"
  WORK_DUMP="$(mktemp /tmp/pano-restore-XXXXXX.dump)"
  TMP_CLEANUP="$WORK_DUMP"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
    -pass "env:BACKUP_PASSPHRASE" -in "$DUMP_FILE" -out "$WORK_DUMP"
fi

trap 'if [[ -n "$TMP_CLEANUP" ]]; then rm -f "$TMP_CLEANUP"; fi' EXIT

docker exec "$CONTAINER" psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$TARGET_DB\";"
docker exec "$CONTAINER" psql -U "$PG_USER" -d postgres -c "CREATE DATABASE \"$TARGET_DB\";"
cat "$WORK_DUMP" | docker exec -i "$CONTAINER" pg_restore -U "$PG_USER" -d "$TARGET_DB" --no-owner --no-acl

docker exec "$CONTAINER" psql -U "$PG_USER" -d "$TARGET_DB" \
  -c "SELECT PostGIS_Version(), (SELECT count(*) FROM events) AS events_count, (SELECT count(*) FROM areas) AS areas_count;"
echo "Restore verification passed into database '$TARGET_DB'."
