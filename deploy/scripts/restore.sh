#!/usr/bin/env bash
# Replaces the database and the uploaded files with a backup. Usage: deploy/scripts/restore.sh backups/20260101-020000
# The database must be empty or disposable: every table in it is dropped first. Same variables as backup.sh.
set -euo pipefail
if command -v sha256sum >/dev/null; then sha=sha256sum; else sha="shasum -a 256"; fi
from=$(cd "$1" && pwd)
cd "$(dirname "$0")/../.."
pg=${PG_EXEC-docker compose exec -T db}
files=${MEDIA_EXEC-docker compose exec -T backend}
database=${PGDATABASE:-simorgh}
media=${MEDIA_ROOT:-/data/media}
(cd "$from" && $sha -c SHA256SUMS)
if [ "${CONFIRM:-}" != "$database" ]; then
  read -r -p "This deletes everything in database '$database'. Type its name to go on: " answer
  [ "$answer" = "$database" ] || { echo "Stopped."; exit 1; }
fi
$pg psql ${PGUSER:+-U "$PGUSER"} ${pg:+-U simorgh} -d "$database" -v ON_ERROR_STOP=1 -qc 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
$pg pg_restore ${PGUSER:+-U "$PGUSER"} ${pg:+-U simorgh} --no-owner --exit-on-error -d "$database" < "$from/database.dump"
gunzip -c "$from/media.tar.gz" | $files tar -C "$media" -xf -
echo "Restored $from"
