#!/usr/bin/env bash
# Saves the database and the uploaded files. Usage: deploy/scripts/backup.sh [folder]
# Without Docker set PG_EXEC="" and MEDIA_EXEC="", PGDATABASE/PGUSER/PGHOST as usual, and MEDIA_ROOT.
set -euo pipefail
if command -v sha256sum >/dev/null; then sha=sha256sum; else sha="shasum -a 256"; fi
cd "$(dirname "$0")/../.."
pg=${PG_EXEC-docker compose exec -T db}
files=${MEDIA_EXEC-docker compose exec -T backend}
database=${PGDATABASE:-simorgh}
media=${MEDIA_ROOT:-/data/media}
out="${1:-backups}/$(date +%Y%m%d-%H%M%S)"
umask 077
mkdir -p "$out"
$pg pg_dump ${PGUSER:+-U "$PGUSER"} ${pg:+-U simorgh} -Fc "$database" > "$out/database.dump"
$files tar -C "$media" -cf - . | gzip > "$out/media.tar.gz"
(cd "$out" && $sha database.dump media.tar.gz > SHA256SUMS)
echo "$out"
# Old copies: keep KEEP_DAYS days when it is set.
if [ -n "${KEEP_DAYS:-}" ]; then find "$(dirname "$out")" -mindepth 1 -maxdepth 1 -type d -name '20*-*' -mtime "+$KEEP_DAYS" -exec rm -r {} +; fi
