#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — one-shot online install script (pulls images from Aliyun ACR)
#  For: customer servers with public internet access and Docker already installed
#  Usage:
#     ACR_USERNAME=<provided by customer> ACR_PASSWORD=<provided by customer> ./install-online.sh [version]
#     ./install-online.sh                  # already docker logged in, or credentials use defaults
#     ./install-online.sh 1.1.23           # pin the app version tag (defaults to latest)
#
#  Flow: log in to ACR -> pull 4 images and retag them to the compose image names
#        -> hand off to install.sh in this directory for .env generation / startup / health check.
#  Difference from the offline variant: no images/ directory and no image tars needed.
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

# ---- Registry address (maintained by the publisher, usually no need to change) ----
REGISTRY="${REGISTRY:-crpi-6qg4d0etn936xhic.cn-hangzhou.personal.cr.aliyuncs.com}"
NAMESPACE="${NAMESPACE:-sally-suite}"
IMAGE_NAME="${IMAGE_NAME:-sally-enterprise}"
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"

APP_TAG="${1:-latest}"
APP_TAG="${APP_TAG#v}"
[ "$APP_TAG" != "latest" ] && APP_TAG="v${APP_TAG}"

# ---- 0. Preflight ----
if ! command -v docker >/dev/null 2>&1; then
  err "Docker not detected. Install Docker (docker-ce) first and retry."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  err "The Docker daemon is not running or the current user lacks permission (try sudo, or add the user to the docker group)."
  exit 1
fi
for f in docker-compose.yml .env.example install.sh; do
  if [ ! -f "$f" ]; then
    err "missing delivery file: $f (it must sit in the same directory as this script)."
    exit 1
  fi
done
ARCH="$(uname -m)"
if [ "$ARCH" != "x86_64" ]; then
  warn "local architecture is ${ARCH}, but the images are published for x86_64 — non-x86 servers may not run them."
fi

info "online install: ${REGISTRY}/${NAMESPACE}   app tag: ${APP_TAG}"

# ---- 1. Login (log in when credentials are given; otherwise assume docker login already happened) ----
if [ -n "${ACR_USERNAME:-}" ] && [ -n "${ACR_PASSWORD:-}" ]; then
  info "logging in to ${REGISTRY} ..."
  printf '%s' "$ACR_PASSWORD" | docker login "$REGISTRY" -u "$ACR_USERNAME" --password-stdin >/dev/null
else
  warn "ACR_USERNAME/ACR_PASSWORD not set, assuming you already ran docker login ${REGISTRY}."
fi

# ---- 2. Pull and retag to the image names used in docker-compose.yml ----
pull_retag() {
  local remote="$1" local_ref="$2"
  info "pulling ${remote} ..."
  docker pull --platform linux/amd64 "$remote"
  docker tag "$remote" "$local_ref"
}

pull_retag "${REGISTRY}/${NAMESPACE}/${IMAGE_NAME}:${APP_TAG}" "${IMAGE_NAME}:latest"
pull_retag "${REGISTRY}/${NAMESPACE}/${REDIS_IMAGE%%:*}:${REDIS_IMAGE#*:}" "$REDIS_IMAGE"
pull_retag "${REGISTRY}/${NAMESPACE}/${POSTGRES_IMAGE%%:*}:${POSTGRES_IMAGE#*:}" "$POSTGRES_IMAGE"
OO_REPO="${ONLYOFFICE_IMAGE%%:*}"; OO_REPO="${OO_REPO//\//-}"
pull_retag "${REGISTRY}/${NAMESPACE}/${OO_REPO}:${ONLYOFFICE_IMAGE#*:}" "$ONLYOFFICE_IMAGE"

info "Done: all images pulled."

# ---- 3. Reuse the offline install flow (skip tar loading) ----
IMAGES_ALREADY_LOADED=1 exec ./install.sh
