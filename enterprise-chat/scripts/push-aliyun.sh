#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — push images to Aliyun Container Registry ACR in one shot (x86 / linux/amd64)
#
#  Note: https://xxxx.mirror.aliyuncs.com is an image *accelerator* — it only speeds up pulls
#        and cannot be a push target. Pushing requires the ACR registry address (console ->
#        Container Registry -> instance -> access credentials), shaped like
#        registry.cn-hangzhou.aliyuncs.com.
#
#  Usage (runs from any directory; REGISTRY/NAMESPACE have built-in defaults):
#     npm run push:aliyun -- 1.1.25          # from enterprise-chat/
#     ACR_USERNAME=aliyun account ACR_PASSWORD=access credential \
#       ./enterprise-chat/scripts/push-aliyun.sh 1.1.25
#     NAMESPACE=other-ns ...                 # override the default namespace
#
#  REGISTRY defaults to the ACR personal-edition public address (pushes from this machine go
#  over the public network; the VPC address
#  crpi-6qg4d0etn936xhic-vpc.cn-hangzhou.personal.cr.aliyuncs.com
#  is only for pulling from Aliyun intranet machines in the same region).
#
#  Optional environment variables:
#     SKIP_BUILD=1     do not rebuild app, push the existing local amd64 sally-enterprise:latest
#     FORCE_PULL=1     opt in to registry access: fresh pull of third-party images + app base
#                      image (default is offline-first — local images are reused and the
#                      build fails fast with a hint if a required image is missing locally)
#     PLATFORM         defaults to linux/amd64 (x86 servers); usually no need to change
#
#  What gets pushed (matching docker-compose.yml / docker-compose.onlyoffice.yml):
#     <REGISTRY>/<NAMESPACE>/sally-enterprise:v<version> and :latest
#     <REGISTRY>/<NAMESPACE>/nginx:1.27-alpine
#     <REGISTRY>/<NAMESPACE>/redis:7-alpine
#     <REGISTRY>/<NAMESPACE>/postgres:16-alpine
#     <REGISTRY>/<NAMESPACE>/onlyoffice-documentserver:latest
#
#  Tip: on ACR personal edition, create the matching repository names in the console first (or
#       enable "auto-create repository"), otherwise push fails with denied.
# ============================================================
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_ROOT="$(cd "$DIR/.." && pwd)"

# shellcheck disable=SC1090
[ -f "$DIR/build.conf" ] && source "$DIR/build.conf"
# shellcheck disable=SC1091
source "$DIR/release/lib-offline.sh"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

REGISTRY="${REGISTRY:-crpi-6qg4d0etn936xhic.cn-hangzhou.personal.cr.aliyuncs.com}"
NAMESPACE="${NAMESPACE:-sally-suite}"
REGISTRY="${REGISTRY#https://}"; REGISTRY="${REGISTRY#http://}"; REGISTRY="${REGISTRY%/}"
if [[ "$REGISTRY" == *mirror.aliyuncs.com* ]]; then
  err "REGISTRY cannot be an accelerator address (*.mirror.aliyuncs.com); use the ACR registry address."
  exit 1
fi

VERSION="${1:-${VERSION:-1.0.0}}"
VERSION="${VERSION#v}"
PLATFORM="${PLATFORM:-linux/amd64}"
IMAGE_NAME="${IMAGE_NAME:-sally-enterprise}"
NGINX_IMAGE="${NGINX_IMAGE:-nginx:1.27-alpine}"
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"

info "target registry: ${REGISTRY}/${NAMESPACE}   platform: ${PLATFORM}   version: v${VERSION}"

# ---- 0. Log in to ACR (log in when credentials are given, otherwise assume docker login already happened) ----
if [ -n "${ACR_USERNAME:-}" ] && [ -n "${ACR_PASSWORD:-}" ]; then
  info "logging in to ${REGISTRY} ..."
  printf '%s' "$ACR_PASSWORD" | docker login "$REGISTRY" -u "$ACR_USERNAME" --password-stdin
else
  warn "ACR_USERNAME/ACR_PASSWORD not set, assuming you already ran docker login ${REGISTRY}."
fi

PUSHED=()

push_ref() {
  local ref="$1"
  info "pushing ${ref} ..."
  docker push "$ref"
  PUSHED+=("$ref")
}

# ---- 1. app image: build (or reuse locally) amd64, then push latest + v<version> ----
APP_LOCAL="${IMAGE_NAME}:latest"
if [ "${SKIP_BUILD:-0}" = "1" ]; then
  if ! offline_image_ref_matches_platform "$APP_LOCAL" "$PLATFORM"; then
    err "local ${APP_LOCAL} is not a ${PLATFORM} image. Drop SKIP_BUILD=1 and rebuild."
    exit 1
  fi
  info "SKIP_BUILD=1, reusing local ${APP_LOCAL} (${PLATFORM})"
else
  # Offline-first: ensure the Dockerfile FROM base image exists locally for PLATFORM,
  # otherwise BuildKit would silently pull it from docker.io during the build.
  NODE_BASE_IMAGE="$(offline_app_base_image "$DIR/Dockerfile")"
  if offline_ensure_platform_image "$NODE_BASE_IMAGE" "$PLATFORM"; then
    info "base image ${NODE_BASE_IMAGE} (${PLATFORM}) ready -> ${OFFLINE_PLATFORM_IMAGE_REF}"
  else
    exit 1
  fi
  info "building app image (${PLATFORM}) -> ${APP_LOCAL} ..."
  docker build --platform="$PLATFORM" \
    -f "$DIR/Dockerfile" \
    -t "$APP_LOCAL" \
    "$MONOREPO_ROOT"
fi

APP_REMOTE="${REGISTRY}/${NAMESPACE}/${IMAGE_NAME}"
docker tag "$APP_LOCAL" "${APP_REMOTE}:latest"
docker tag "$APP_LOCAL" "${APP_REMOTE}:v${VERSION}"
push_ref "${APP_REMOTE}:latest"
push_ref "${APP_REMOTE}:v${VERSION}"

# ---- 2. Third-party images: make sure an amd64 copy exists locally, rename, then push ----
# The repository name is the image name with / replaced by - (ACR repositories are single-level); the tag stays the same.
push_third_party() {
  local img="$1"
  local repo="${img%%:*}"
  repo="${repo//\//-}"
  local tag="${img#*:}"
  local remote="${REGISTRY}/${NAMESPACE}/${repo}:${tag}"

  if ! offline_ensure_platform_image "$img" "$PLATFORM"; then
    err "failed to obtain ${img} (${PLATFORM}), check network / Docker."
    exit 1
  fi
  docker tag "$OFFLINE_PLATFORM_IMAGE_REF" "$remote"
  push_ref "$remote"
}

push_third_party "$NGINX_IMAGE"
push_third_party "$REDIS_IMAGE"
push_third_party "$POSTGRES_IMAGE"
push_third_party "$ONLYOFFICE_IMAGE"

echo
info "Done: all pushes complete, ${#PUSHED[@]} tag(s):"
for ref in "${PUSHED[@]}"; do echo "   $ref"; done
echo
info "How to use this on the server (x86 server, run docker login ${REGISTRY} first):"
repo_of() { local r="${1%%:*}"; echo "${r//\//-}"; }
NGINX_REPO="$(repo_of "$NGINX_IMAGE")"; NGINX_TAG="${NGINX_IMAGE#*:}"
REDIS_REPO="$(repo_of "$REDIS_IMAGE")"; REDIS_TAG="${REDIS_IMAGE#*:}"
PG_REPO="$(repo_of "$POSTGRES_IMAGE")"; PG_TAG="${POSTGRES_IMAGE#*:}"
OO_REPO="$(repo_of "$ONLYOFFICE_IMAGE")"; OO_TAG="${ONLYOFFICE_IMAGE#*:}"
cat <<EOF
   # app / onlyoffice can point straight at ACR through .env:
   SALLY_IMAGE=${APP_REMOTE}:v${VERSION}
   ONLYOFFICE_IMAGE=${REGISTRY}/${NAMESPACE}/${OO_REPO}:${OO_TAG}

   # nginx / redis / postgres use fixed image names in compose, so just retag them after pulling:
   docker pull ${REGISTRY}/${NAMESPACE}/${NGINX_REPO}:${NGINX_TAG} && docker tag ${REGISTRY}/${NAMESPACE}/${NGINX_REPO}:${NGINX_TAG} ${NGINX_IMAGE}
   docker pull ${REGISTRY}/${NAMESPACE}/${REDIS_REPO}:${REDIS_TAG} && docker tag ${REGISTRY}/${NAMESPACE}/${REDIS_REPO}:${REDIS_TAG} ${REDIS_IMAGE}
   docker pull ${REGISTRY}/${NAMESPACE}/${PG_REPO}:${PG_TAG} && docker tag ${REGISTRY}/${NAMESPACE}/${PG_REPO}:${PG_TAG} ${POSTGRES_IMAGE}
EOF
