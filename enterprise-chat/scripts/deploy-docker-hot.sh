#!/usr/bin/env bash
# Copy already-built server/public (and optionally the server/dist bundle) into a running app container. This script runs no npm build.
#
#   ./deploy-docker-hot.sh                    # full: default public dirs + server bundle
#   ./deploy-docker-hot.sh office-chat         # copy only public/office-chat (server bundle untouched)
#   DEPLOY_SERVER_ONLY=1 ./deploy-docker-hot.sh   # copy only the two bundles under server/dist
#
#   npm run deploy:enter-docker -- office-chat
#
# Build the artifacts yourself before deploying, e.g.:
#   npm run build:enter-plugins at the repo root; plus npm run build in enterprise-chat/web-admin, docs-site and server
#   sally-chat: build with npm run build:chat-enter and copy it separately; only-chat is part of the full run (needs build:only-enter), or pass only-chat as an argument
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTERPRISE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
PUBLIC_ROOT="${ENTERPRISE_DIR}/server/public"
BUNDLE_SRC="${ENTERPRISE_DIR}/server/dist/bundle.js"
MIGRATE_BUNDLE_SRC="${ENTERPRISE_DIR}/server/dist/migrate-bundle.js"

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

FULL_PUBLIC_DIRS=(
  admin
  welcome
  docs
  office-chat
  outlook-chat
  only-chat
  sally-chat
  wps-doc
  wps-sheet
  wps-slide
)

declare -a COPY_DIRS=()
mode="full"   # full | public-only | server-only

if [[ "${DEPLOY_SERVER_ONLY:-}" == "1" ]]; then
  if [[ $# -gt 0 ]]; then
    echo "error: do not pass public dir arguments when DEPLOY_SERVER_ONLY=1" >&2
    exit 1
  fi
  mode="server-only"
elif [[ $# -gt 0 ]]; then
  mode="public-only"
  for arg in "$@"; do
    if [[ "${arg}" == *"/"* || "${arg}" == *".."* ]]; then
      echo "error: invalid public dir name: ${arg}" >&2
      exit 1
    fi
    COPY_DIRS+=("${arg}")
  done
fi

echo "==> Target container: ${CONTAINER}"
case "${mode}" in
  full) echo "==> mode: full (public/* + server bundle)" ;;
  public-only) echo "==> mode: public-only (${COPY_DIRS[*]})" ;;
  server-only) echo "==> mode: server-only (dist bundle + migrate)" ;;
esac

# ── public: copy server/public/<dir> ─────────────────────────
deploy_public_dir() {
  local name="$1"
  local src="${PUBLIC_ROOT}/${name}"
  if [[ ! -d "${src}" ]]; then
    echo "warn: missing ${src}, skip ${name}" >&2
    return 1
  fi
  echo "==> docker cp → /app/server/public/${name}"
  docker exec -u root "${CONTAINER}" rm -rf "/app/server/public/${name}"
  docker cp "${src}" "${CONTAINER}:/app/server/public/"
  return 0
}

declare -a CHOWN_TARGETS=()

deploy_public_batch() {
  local -a dirs=("$@")
  for name in "${dirs[@]}"; do
    if deploy_public_dir "${name}"; then
      CHOWN_TARGETS+=(/app/server/public/"${name}")
    fi
  done
}

if [[ "${mode}" == "full" ]]; then
  deploy_public_batch "${FULL_PUBLIC_DIRS[@]}"
elif [[ "${mode}" == "public-only" ]]; then
  deploy_public_batch "${COPY_DIRS[@]}"
fi

# ── server: copy only the build outputs dist/bundle.js + dist/migrate-bundle.js (no server sources) ─
RUN_MIGRATE=0

deploy_server_bundle() {
  if [[ ! -f "${BUNDLE_SRC}" || ! -f "${MIGRATE_BUNDLE_SRC}" ]]; then
    echo "error: missing server dist (cd enterprise-chat/server && npm run build)" >&2
    exit 1
  fi
  echo "==> docker cp → /app/server/dist/bundle.js"
  docker cp "${BUNDLE_SRC}" "${CONTAINER}:/app/server/dist/bundle.js"
  echo "==> docker cp → /app/server/dist/migrate-bundle.js"
  docker cp "${MIGRATE_BUNDLE_SRC}" "${CONTAINER}:/app/server/dist/migrate-bundle.js"
  CHOWN_TARGETS+=(/app/server/dist/bundle.js /app/server/dist/migrate-bundle.js)
  RUN_MIGRATE=1
}

if [[ "${mode}" == "full" || "${mode}" == "server-only" ]]; then
  deploy_server_bundle
fi

if [[ ${#CHOWN_TARGETS[@]} -eq 0 ]]; then
  echo "error: nothing to deploy" >&2
  exit 1
fi

docker exec -u root "${CONTAINER}" chown -R enterprise:nodejs "${CHOWN_TARGETS[@]}"

if [[ "${RUN_MIGRATE}" == "1" ]]; then
  echo "==> database migrate"
  docker exec "${CONTAINER}" node server/dist/migrate.js
fi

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