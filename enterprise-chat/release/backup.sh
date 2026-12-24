#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — backup script
#  Backs up the PostgreSQL database + the application data volume (app-data)
#  Output goes to backups/<timestamp>/, keeping the 7 most recent by default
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

[ -f .env ] || { err ".env not found"; exit 1; }
PG_USER="$(grep -E '^POSTGRES_USER=' .env | head -1 | cut -d= -f2)"; PG_USER="${PG_USER:-sally}"
PG_DB="$(grep -E '^POSTGRES_DATABASE=' .env | head -1 | cut -d= -f2)"; PG_DB="${PG_DB:-sallysuite}"

KEEP="${KEEP:-7}"
TS="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$RELEASE_DIR/backups/$TS"
mkdir -p "$BACKUP_DIR"

# ---- 1. Database backup ----
info "backing up the PostgreSQL database ($PG_DB) ..."
if $COMPOSE ps db >/dev/null 2>&1; then
  if $COMPOSE exec -T db pg_dump -U "$PG_USER" "$PG_DB" > "$BACKUP_DIR/db.sql" 2>/dev/null; then
    info "  ✓ database backup: backups/$TS/db.sql"
  else
    warn "  ✗ database backup failed — check the db service and the POSTGRES_* settings in .env"
    rm -f "$BACKUP_DIR/db.sql"
  fi
else
  warn "  the db service is not running, skipping the database backup."
fi

# ---- 2. Application data volume backup ----
info "backing up the application data volume (app-data) ..."
APP_VOL="$($COMPOSE volume ls -q 2>/dev/null | grep "app-data$" | head -1 || true)"
if [ -n "$APP_VOL" ]; then
  if docker run --rm -v "$APP_VOL":/data -v "$BACKUP_DIR":/backup alpine \
      sh -c "tar czf /backup/app-data.tar.gz -C /data ."; then
    info "  ✓ application data backup: backups/$TS/app-data.tar.gz"
  else
    warn "  ✗ application data backup failed"
  fi
else
  warn "  no app-data volume found, skipping."
fi

# ---- 3. Prune old backups, keeping only the most recent KEEP ----
info "pruning backups older than the ${KEEP} most recent ..."
ls -1t "$RELEASE_DIR"/backups 2>/dev/null | tail -n +$((KEEP+1)) | while read -r d; do
  [ -d "$RELEASE_DIR/backups/$d" ] || continue
  rm -rf "$RELEASE_DIR/backups/$d"
  warn "  removed old backup: $d"
done

info "Done: backup complete at backups/$TS"
info "   Restore the database with: ${COMPOSE} exec -T db psql -U $PG_USER $PG_DB < backups/$TS/db.sql"
