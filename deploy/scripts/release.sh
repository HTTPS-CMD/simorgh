#!/usr/bin/env bash
# Builds the site on this computer and starts it on a server that cannot reach the npm registry.
# Usage: DOMAIN=shop.example.com deploy/scripts/release.sh root@server [/opt/simorgh]
#        ONLY=backend skips the site when nothing in frontend/ changed.
# The server keeps its own .env (docs/DEPLOYMENT.md). Its database, uploads and other sites are not touched.
set -euo pipefail
cd "$(dirname "$0")/../.."
host=${1:?server}; dir=${2:-/opt/simorgh}; : "${DOMAIN:?set DOMAIN}"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
export COPYFILE_DISABLE=1
remote() { ssh -o ServerAliveInterval=20 "$host" "$@"; }
remote "mkdir -p '$dir'"

if [ "${ONLY:-}" != backend ]; then
  mkdir "$work/frontend"
  tar -C frontend --exclude=./node_modules --exclude=./.next --exclude='./.env*' --exclude=./test-results --exclude=./playwright-report -cf - . | tar -C "$work/frontend" -xf -
  # The image library is native code: fetch the server's version next to this computer's.
  printf '\nsupportedArchitectures:\n  os: [current, linux]\n  cpu: [current, x64]\n  libc: [current, musl]\n' >> "$work/frontend/pnpm-workspace.yaml"
  (cd "$work/frontend" && pnpm install --frozen-lockfile --prefer-offline >/dev/null && BACKEND_URL=http://backend:8000 SITE_URL="https://$DOMAIN" NEXT_TELEMETRY_DISABLED=1 pnpm build)
  app="$work/frontend/.next/standalone"
  cp -R "$work/frontend/.next/static" "$app/.next/static"
  [ -d "$app/public" ] || cp -R "$work/frontend/public" "$app/public"
  for p in "$work"/frontend/node_modules/.pnpm/@img+sharp-*linuxmusl-x64@*; do
    cp -R "$p" "$app/node_modules/.pnpm/"
    case $(basename "$p") in *libvips*) name=sharp-libvips-linuxmusl-x64 ;; *) name=sharp-linuxmusl-x64 ;; esac
    for owner in "$app"/node_modules/.pnpm/sharp@*/node_modules/@img; do ln -sfn "../../../$(basename "$p")/node_modules/@img/$name" "$owner/$name"; done
  done
  rm -rf "$app"/node_modules/.pnpm/@img+sharp-*darwin* "$app"/node_modules/.pnpm/sharp@*/node_modules/@img/*darwin*
  cp frontend/Dockerfile.prebuilt "$app/"
  tar --no-xattrs -C "$app" -czf - . | remote "cd '$dir' && rm -rf frontend-build.new && mkdir frontend-build.new && tar xzf - -C frontend-build.new && rm -rf frontend-build && mv frontend-build.new frontend-build"
fi

# Code only: whatever git ignores (.env, .local, media) never leaves this computer.
git ls-files -z --cached --others --exclude-standard -- backend deploy docs docker-compose.yml docker-compose.proxy.yml .env.example \
  | while IFS= read -r -d '' f; do if [ -e "$f" ]; then printf '%s\0' "$f"; fi; done \
  | tar --null --no-xattrs -T - -czf - | remote "cd '$dir' && rm -rf backend.new && mkdir backend.new && tar xzf - -C backend.new && rm -rf backend && cp -a backend.new/. . && rm -rf backend.new"
remote "cd '$dir'; test -s .env || { echo 'Files are in place. Fill in $dir/.env, then run this again.'; exit 1; }
  docker compose build -q && docker compose up -d --remove-orphans && docker compose exec -T nginx nginx -s reload && docker compose ps"
