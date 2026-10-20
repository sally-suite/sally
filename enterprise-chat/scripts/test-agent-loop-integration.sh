#!/usr/bin/env bash
# Start enterprise docker compose (if needed) and run agent-loop HTTP integration tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Do not `source .env` — values like SITE_NAME=Sally Enterprise break bash.
if [[ -z "${ADMIN_PASSWORD:-}" && -f .env ]]; then
  ADMIN_PASSWORD="$(grep -E '^ADMIN_PASSWORD=' .env | head -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//')"
  export ADMIN_PASSWORD
fi

if [[ -z "${ADMIN_PASSWORD:-}" ]]; then
  echo "Set ADMIN_PASSWORD in enterprise-chat/.env or export ADMIN_PASSWORD before running integration tests." >&2
  exit 1
fi

if [[ "${COMPOSE_BUILD:-1}" == "1" ]]; then
  echo "==> docker compose build app (monorepo context — includes agent-loop)"
  docker compose build app
fi

if [[ "${COMPOSE_UP:-1}" == "1" ]]; then
  echo "==> docker compose up -d --wait"
  docker compose up -d --wait
fi

export BASE_URL="${BASE_URL:-http://localhost:3000}"
export ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"

echo "==> HTTP integration tests against ${BASE_URL}"
cd server
npm run test:agent-loop:http
