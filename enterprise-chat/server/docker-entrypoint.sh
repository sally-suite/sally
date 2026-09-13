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

echo "── Starting server ──"
exec "$@"
