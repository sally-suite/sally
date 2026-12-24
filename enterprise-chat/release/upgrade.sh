#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — upgrade script
#  Usage:
#     ./upgrade.sh                          # load every new image under images/ and recreate
#     ./upgrade.sh /path/to/new-app.tar     # load only the given image tar and recreate
#  Notes: data lives in the volumes (pg-data / app-data), so upgrading never loses data
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "docker compose not found"
  exit 1
fi

[ -f .env ] || { err ".env not found — run ./install.sh first."; exit 1; }

TARBALL="${1:-}"
if [ -n "$TARBALL" ]; then
  [ -f "$TARBALL" ] || { err "image tar does not exist: $TARBALL"; exit 1; }
  info "loading image: $TARBALL"
  docker load -i "$TARBALL"
else
  info "loading every image tar under images/ ..."
  local_loaded=0
  for t in images/*.tar; do
    if [ -f "$t" ]; then
      info "loading image: $(basename "$t")"
      docker load -i "$t"
      local_loaded=1
    fi
  done
  if [ "$local_loaded" -eq 0 ]; then
    err "no image tars found under images/. Pass one explicitly: ./upgrade.sh /path/to/app.tar"
    exit 1
  fi
fi

info "recreating containers (volumes are preserved so no data is lost; --pull never avoids remote images)..."
$COMPOSE up -d --pull never

info "Done: upgrade complete. Verify the service with ${COMPOSE} ps or by requesting /health."
