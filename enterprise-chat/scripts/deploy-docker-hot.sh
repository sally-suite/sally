#!/usr/bin/env bash
# Hot-deploy enterprise enter UI + only-chat UI + admin UI + server bundle into a running app container (no image rebuild).
# Skip individual builds: SKIP_ENTER_BUILD=1 SKIP_ONLY_CHAT_BUILD=1 SKIP_ADMIN_BUILD=1 SKIP_SERVER_BUILD=1.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTERPRISE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${ENTERPRISE_DIR}/.." && pwd)"

CONTAINER="${DOCKER_APP_CONTAINER:-}"
if [[ -z "${CONTAINER}" ]]; then
  CONTAINER="$(docker ps --format '{{.Names}}' 2>/dev/null | grep -E '^enterprise-chat-app-' | head -1 || true)"
fi
if [[ -z "${CONTAINER}" ]]; then
  echo "error: no running enterprise-chat app container (expected name enterprise-chat-app-*)." >&2
  echo "  Start stack: cd enterprise-chat && docker compose up -d" >&2
  echo "  Or set DOCKER_APP_CONTAINER=<name>" >&2
  exit 1
fi

echo "==> Target container: ${CONTAINER}"

if [[ "${SKIP_ENTER_BUILD:-}" != "1" ]]; then
  echo "==> build:enter (sally-chat → enterprise-chat/server/public/sally-chat)"
  (cd "${REPO_ROOT}/sally-chat" && npm run build:enter)
else
  echo "==> skip enter build (SKIP_ENTER_BUILD=1)"
fi

if [[ "${SKIP_ONLY_CHAT_BUILD:-}" != "1" ]]; then
  echo "==> build:enter (only-chat → enterprise-chat/server/public/only-chat)"
  (cd "${REPO_ROOT}/only-chat" && npm run build:enter)
else
  echo "==> skip only-chat build (SKIP_ONLY_CHAT_BUILD=1)"
fi

if [[ "${SKIP_ADMIN_BUILD:-}" != "1" ]]; then
  echo "==> build:admin (web-admin → enterprise-chat/server/public/admin)"
  (cd "${ENTERPRISE_DIR}/web-admin" && npm run build)
else
  echo "==> skip admin build (SKIP_ADMIN_BUILD=1)"
fi

if [[ "${SKIP_SERVER_BUILD:-}" != "1" ]]; then
  echo "==> enterprise server bundle"
  (cd "${ENTERPRISE_DIR}/server" && npm run build)
else
  echo "==> skip server build (SKIP_SERVER_BUILD=1)"
fi

PUBLIC_SRC="${ENTERPRISE_DIR}/server/public/sally-chat"
ADMIN_SRC="${ENTERPRISE_DIR}/server/public/admin"
ONLY_CHAT_SRC="${ENTERPRISE_DIR}/server/public/only-chat"
BUNDLE_SRC="${ENTERPRISE_DIR}/server/dist/bundle.js"
MIGRATE_BUNDLE_SRC="${ENTERPRISE_DIR}/server/dist/migrate-bundle.js"

if [[ ! -d "${PUBLIC_SRC}" ]]; then
  echo "error: missing ${PUBLIC_SRC}" >&2
  exit 1
fi
if [[ ! -d "${ADMIN_SRC}" ]]; then
  echo "error: missing ${ADMIN_SRC}" >&2
  exit 1
fi
if [[ ! -f "${BUNDLE_SRC}" ]]; then
  echo "error: missing ${BUNDLE_SRC}" >&2
  exit 1
fi
if [[ ! -f "${MIGRATE_BUNDLE_SRC}" ]]; then
  echo "error: missing ${MIGRATE_BUNDLE_SRC}" >&2
  exit 1
fi

# Assets are owned either by the image user (node) or by the host uid that docker cp
# preserves (501), so the runtime user cannot unlink them; always remove as root.
echo "==> docker cp → /app/server/public/sally-chat"
docker exec -u root "${CONTAINER}" rm -rf /app/server/public/sally-chat
docker cp "${PUBLIC_SRC}" "${CONTAINER}:/app/server/public/"

echo "==> docker cp → /app/server/public/admin"
docker exec -u root "${CONTAINER}" rm -rf /app/server/public/admin
docker cp "${ADMIN_SRC}" "${CONTAINER}:/app/server/public/"

ONLY_CHAT_DEPLOYED=0
# only-chat (OnlyOffice plugin entries, e.g. doc-chat) is optional: warn instead of
# failing so environments that never build it can still hot-deploy.
if [[ -d "${ONLY_CHAT_SRC}" ]]; then
  echo "==> docker cp → /app/server/public/only-chat"
  docker exec -u root "${CONTAINER}" rm -rf /app/server/public/only-chat
  docker cp "${ONLY_CHAT_SRC}" "${CONTAINER}:/app/server/public/"
  ONLY_CHAT_DEPLOYED=1
else
  echo "warn: missing ${ONLY_CHAT_SRC}, skip only-chat assets" >&2
fi

echo "==> docker cp → /app/server/dist/bundle.js"
docker cp "${BUNDLE_SRC}" "${CONTAINER}:/app/server/dist/bundle.js"

echo "==> docker cp → /app/server/dist/migrate-bundle.js"
docker cp "${MIGRATE_BUNDLE_SRC}" "${CONTAINER}:/app/server/dist/migrate-bundle.js"

CHOWN_TARGETS=(
  /app/server/public/sally-chat
  /app/server/public/admin
  /app/server/dist/bundle.js
  /app/server/dist/migrate-bundle.js
)
if [[ "${ONLY_CHAT_DEPLOYED}" == "1" ]]; then
  CHOWN_TARGETS+=(/app/server/public/only-chat)
fi

docker exec -u root "${CONTAINER}" chown -R enterprise:nodejs "${CHOWN_TARGETS[@]}"

echo "==> database migrate (schema sync for new models)"
docker exec "${CONTAINER}" node server/dist/migrate.js

echo "==> restart ${CONTAINER}"
docker restart "${CONTAINER}" >/dev/null

HEALTH_URL="${ENTERPRISE_HEALTH_URL:-http://localhost:3000/health}"
TRIES="${DEPLOY_HEALTH_RETRIES:-30}"
echo "==> wait for health (${HEALTH_URL})"
for ((i = 1; i <= TRIES; i++)); do
  if curl -sf "${HEALTH_URL}" >/dev/null 2>&1; then
    echo "==> deploy ok (healthy after ${i} attempt(s))"
    exit 0
  fi
  sleep 2
done

echo "error: health check failed after ${TRIES} attempts" >&2
exit 1
