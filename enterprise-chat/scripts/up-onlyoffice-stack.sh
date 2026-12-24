#!/usr/bin/env bash
# Build Sally enter SPA + enterprise image, then start stack with OnlyOffice.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENTERPRISE="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT"
echo "── npm run build:enter (sally-chat + enter plugin frontend → enterprise-chat/server/public) ──"
npm run build:enter

cd "$ENTERPRISE"
if [[ ! -f .env ]]; then
  echo "Missing enterprise-chat/.env — copy from .env.example and set passwords."
  exit 1
fi

# Free port 8000 if an old standalone OnlyOffice container is running.
if docker ps --format '{{.Names}}' | grep -qx 'onlyoffice-documentserver'; then
  echo "── Stopping standalone onlyoffice-documentserver (port 8000) ──"
  docker stop onlyoffice-documentserver >/dev/null || true
fi

echo "── Building & starting enterprise + postgres + nginx + onlyoffice ──"
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --build

echo ""
echo "Done."
echo "  Sally:      http://localhost:${PORT:-3000}"
echo "  OnlyOffice: http://localhost:${ONLYOFFICE_PORT:-8000}/welcome/"
echo "  Logs:       docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml logs -f app onlyoffice"
