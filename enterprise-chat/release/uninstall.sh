#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — uninstall script
#  Default: stop the containers and keep the data volumes (restart anytime with ./install.sh)
#  --purge: stop and DELETE every data volume (database and uploads are lost permanently!)
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "docker compose not found"
  exit 1
fi

PURGE=0
for arg in "$@"; do
  [ "$arg" = "--purge" ] && PURGE=1
done

if [ "$PURGE" -eq 1 ]; then
  warn "about to stop the stack and DELETE every data volume (the database and uploads will be lost permanently)..."
  read -r -p "Delete the data volumes? Type yes to continue: " ans
  [ "$ans" = "yes" ] || { info "Cancelled."; exit 0; }
  $COMPOSE down -v
  info "Done: containers and data volumes stopped and removed."
else
  warn "stopping containers (data volumes are kept, restart anytime with ./install.sh)..."
  $COMPOSE down
  info "Done: containers stopped. To remove the data as well, run: ./uninstall.sh --purge"
fi
