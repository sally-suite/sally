#!/bin/sh
# ============================================================
# Container entrypoint for Sally Enterprise.
#
# Runs the database migration (schema sync + admin seeding)
# ONCE before starting the app server. The migration is guarded
# by a PostgreSQL advisory lock, so this stays safe even when
# multiple app containers start concurrently
# (e.g. `docker compose up --scale app=3` or rolling deploys).
#
# If the migration fails, the container exits non-zero and no
# app instance starts against a wrong schema.
# ============================================================
set -e

echo "── Running database migration ──"
node server/dist/migrate.js

echo "── Seeding data directory ──"
# Merge pre-bundled seed templates (config/skills) into DATA_DIR.
# Same semantics as the desktop app's init-user-dir.js: copy seed files on
# first boot, then on every start only fill in files that don't exist yet —
# user/admin modifications are never overwritten. Safe to re-run because the
# data dir lives on the app-data volume.
SEED_DIR="/app/server/seed"
SEED_DEST="${DATA_DIR:-/app/server/data}"
if [ -d "$SEED_DIR" ] && [ "$(ls -A "$SEED_DIR")" ]; then
  mkdir -p "$SEED_DEST"
  # Copy each seed file only if it doesn't exist yet in DATA_DIR — same
  # "fill in the gaps, never overwrite" semantics as the desktop app's
  # init-user-dir.js. busybox `cp -n` and `tar -xk` are unreliable here
  # (silent no-op / aborts on first conflict), so do it file by file.
  cd "$SEED_DIR" || true
  find . -type f ! -name '.*' | while IFS= read -r f; do
    if [ ! -e "$SEED_DEST/$f" ]; then
      mkdir -p "$SEED_DEST/$(dirname "$f")"
      cp "$f" "$SEED_DEST/$f"
      echo "  seeded: $f"
    fi
  done
  cd /app || true
  echo "── Seeded $SEED_DEST from $SEED_DIR ──"
fi

# MCP connector marketplace (large tree): copy once if catalog index is absent.
MARKETPLACE_SEED="$SEED_DIR/connectors-marketplace"
MARKETPLACE_DEST="$SEED_DEST/connectors-marketplace"
MARKETPLACE_INDEX="$MARKETPLACE_DEST/.codebuddy-connector/connectors.json"
if [ -d "$MARKETPLACE_SEED" ] && [ ! -f "$MARKETPLACE_INDEX" ]; then
  mkdir -p "$MARKETPLACE_DEST"
  echo "── Seeding connector marketplace into $MARKETPLACE_DEST ──"
  cp -R "$MARKETPLACE_SEED/." "$MARKETPLACE_DEST/"
fi

echo "── Starting server ──"
exec "$@"
