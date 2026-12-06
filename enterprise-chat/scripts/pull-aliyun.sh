#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — one-shot ACR image pull on the ECS server (x86 / linux/amd64)
#
#  Companion to scripts/push-aliyun.sh: after pulling, images are retagged back to the
#  original names in docker-compose.yml / docker-compose.onlyoffice.yml, so compose needs
#  no image configuration changes.
#
#  Usage (run on the ECS instance):
#     ACR_USERNAME=aliyun account ACR_PASSWORD=access credential \
#       ./pull-aliyun.sh [app version tag, defaults to latest]
#
#  Optional environment variables:
#     USE_VPC=1      pull through the VPC endpoint (Aliyun ECS in the Hangzhou region only, saves public traffic)
#     NAMESPACE      defaults to sally-suite
#     REGISTRY       explicit registry address (overrides USE_VPC)
#
#  Start once the pull finishes:
#     docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d
# ============================================================
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck disable=SC1090
[ -f "$DIR/build.conf" ] && source "$DIR/build.conf"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

PUBLIC_REGISTRY="crpi-6qg4d0etn936xhic.cn-hangzhou.personal.cr.aliyuncs.com"
VPC_REGISTRY="crpi-6qg4d0etn936xhic-vpc.cn-hangzhou.personal.cr.aliyuncs.com"
if [ "${USE_VPC:-0}" = "1" ]; then
  REGISTRY="${REGISTRY:-$VPC_REGISTRY}"
else
  REGISTRY="${REGISTRY:-$PUBLIC_REGISTRY}"
fi
NAMESPACE="${NAMESPACE:-sally-suite}"
APP_TAG="${1:-latest}"
APP_TAG="${APP_TAG#v}"
[ "$APP_TAG" != "latest" ] && APP_TAG="v${APP_TAG}"

IMAGE_NAME="${IMAGE_NAME:-sally-enterprise}"
NGINX_IMAGE="${NGINX_IMAGE:-nginx:1.27-alpine}"
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"

info "source: ${REGISTRY}/${NAMESPACE}   app tag: ${APP_TAG}"

if [ -n "${ACR_USERNAME:-}" ] && [ -n "${ACR_PASSWORD:-}" ]; then
  info "logging in to ${REGISTRY} ..."
  printf '%s' "$ACR_PASSWORD" | docker login "$REGISTRY" -u "$ACR_USERNAME" --password-stdin
else
  warn "ACR_USERNAME/ACR_PASSWORD not set, assuming you already ran docker login ${REGISTRY}."
fi

# Pull the ACR images and retag them back to the compose image names
pull_retag() {
  local remote="$1" local_ref="$2"
  info "pulling ${remote} ..."
  docker pull --platform linux/amd64 "$remote"
  docker tag "$remote" "$local_ref"
  info "  -> ${local_ref}"
}

pull_retag "${REGISTRY}/${NAMESPACE}/${IMAGE_NAME}:${APP_TAG}" "${IMAGE_NAME}:latest"
pull_retag "${REGISTRY}/${NAMESPACE}/${NGINX_IMAGE//\//-}" "$NGINX_IMAGE"
pull_retag "${REGISTRY}/${NAMESPACE}/${REDIS_IMAGE//\//-}" "$REDIS_IMAGE"
pull_retag "${REGISTRY}/${NAMESPACE}/${POSTGRES_IMAGE//\//-}" "$POSTGRES_IMAGE"
OO_REPO="${ONLYOFFICE_IMAGE%%:*}"; OO_REPO="${OO_REPO//\//-}"
pull_retag "${REGISTRY}/${NAMESPACE}/${OO_REPO}:${ONLYOFFICE_IMAGE#*:}" "$ONLYOFFICE_IMAGE"

echo
info "Done: images are ready (all linux/amd64). Start with:"
echo "   cd $DIR"
echo "   docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d"
warn "Before starting, confirm .env sets POSTGRES_PASSWORD / JWT_SECRET / ADMIN_PASSWORD (see .env.example or README)."
