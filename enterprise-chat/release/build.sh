#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — publisher one-shot packaging script (run on a networked build machine)
#  Usage:
#     ./build.sh 1.0.0                 # builds x86_64 (linux/amd64) by default
#     PLATFORM=linux/arm64 ./build.sh 1.0.0   # build arm64
#  Artifacts:
#     release/images/sally-enterprise-v<version>.tar
#     release/images/postgres-16-alpine.tar
#     release/images/redis-7-alpine.tar
#     release/images/onlyoffice-documentserver-de.tar
#  Notes: the app image is always tagged sally-enterprise:latest (matching the image key in
#         docker-compose.yml); the version number only shows up in the tar file name and the
#         reference tag.
# ============================================================
set -euo pipefail

ENTERPRISE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Dockerfile COPY paths are relative to mate-chat monorepo root (see docker-compose.yml).
MONOREPO_ROOT="$(cd "$ENTERPRISE_DIR/.." && pwd)"
RELEASE_DIR="$ENTERPRISE_DIR/release"
IMAGES_DIR="$RELEASE_DIR/images"

# shellcheck disable=SC1091
source "$RELEASE_DIR/lib-offline.sh"

VERSION="${1:-}"
if [ -z "$VERSION" ]; then
  echo "usage: $0 <version>  e.g. ./build.sh 1.0.0" >&2
  exit 1
fi
VERSION="${VERSION#v}"   # accept v1.0.0 as well; strip the leading v consistently

# x86_64 is the default architecture (the most common one); cross-building amd64 on Apple
# Silicon also relies on --platform.
# --platform is always enforced so an arm64 image is never accidentally shipped to an x86 server.
PLATFORM="${PLATFORM:-linux/amd64}"

# Overridable from enterprise-chat/build.conf (exported by the parent process when the root
# build.sh calls release/build.sh)
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"
ONLYOFFICE_TAR_BASENAME="${ONLYOFFICE_TAR_BASENAME:-onlyoffice-documentserver}"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

# Echo the target architecture for confirmation (prevents shipping the wrong one)
HOST_ARCH="$(uname -m)"
info "build platform: ${PLATFORM}   (host architecture: ${HOST_ARCH})"
if [ "$PLATFORM" = "linux/arm64" ] && [ "$HOST_ARCH" = "x86_64" ]; then
  warn "building arm64 images on this x86_64 host requires Docker qemu/binfmt support."
fi
if [ "$PLATFORM" = "linux/amd64" ] && [ "$HOST_ARCH" = "arm64" ]; then
  warn "cross-building x86_64 images on Apple Silicon (arm64) — make sure Docker emulation is enabled."
fi

# ---- 1. Build the app image (tagged latest to match compose) ----
# Offline-first: make sure the FROM base image exists locally for PLATFORM before
# docker build, otherwise BuildKit would silently pull it from docker.io.
NODE_BASE_IMAGE="$(offline_app_base_image "$ENTERPRISE_DIR/Dockerfile")"
if offline_ensure_platform_image "$NODE_BASE_IMAGE" "$PLATFORM"; then
  info "base image ${NODE_BASE_IMAGE} (${PLATFORM}) ready -> ${OFFLINE_PLATFORM_IMAGE_REF}"
else
  exit 1
fi
info "building app image (${PLATFORM}) -> sally-enterprise:latest ..."
info "build context: ${MONOREPO_ROOT}  (Dockerfile: enterprise-chat/Dockerfile)"
docker build --platform="$PLATFORM" \
  -f "$ENTERPRISE_DIR/Dockerfile" \
  -t sally-enterprise:latest \
  "$MONOREPO_ROOT"

# Keep a versioned reference tag (handy for local identification, not used by compose)
docker tag sally-enterprise:latest "sally-enterprise:v${VERSION}"

# ---- 2. Export the app image tar (saving latest, matching the compose image key) ----
mkdir -p "$IMAGES_DIR"
APP_TAR="$IMAGES_DIR/sally-enterprise-v${VERSION}.tar"
info "exporting app image -> $APP_TAR ..."
docker save -o "$APP_TAR" sally-enterprise:latest

# ---- 3. Export the postgres image tar ----
# Cached per platform under sally-offline-cache/* so a tag pointing at local arm64 cannot be
# mistaken for a missing amd64 image. Offline-first by default: the registry is only
# accessed with FORCE_PULL=1 ./build.sh <version> (or after a manual docker pull).
PG_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
PG_TAR="$IMAGES_DIR/postgres-16-alpine.tar"
if offline_ensure_platform_image "$PG_IMAGE" "$PLATFORM"; then
  info "${PG_IMAGE} (${PLATFORM}) ready -> ${OFFLINE_PLATFORM_IMAGE_REF} (FORCE_PULL=1 to re-pull from the registry)"
else
  exit 1
fi
info "exporting ${PG_IMAGE} (${PLATFORM}) -> $PG_TAR ..."
# docker save records only the refs passed on its command line, so saving the
# internal cache tag would make `docker load` restore a tag docker-compose.yml
# does not reference. Tag the real ref and save that instead.
docker tag "$OFFLINE_PLATFORM_IMAGE_REF" "$PG_IMAGE"
docker save -o "$PG_TAR" "$PG_IMAGE"

# ---- 4. Export the OnlyOffice Document Server image tar ----
OO_TAR="$IMAGES_DIR/${ONLYOFFICE_TAR_BASENAME}.tar"
if offline_ensure_platform_image "$ONLYOFFICE_IMAGE" "$PLATFORM"; then
  info "${ONLYOFFICE_IMAGE} (${PLATFORM}) ready -> ${OFFLINE_PLATFORM_IMAGE_REF} (FORCE_PULL=1 to re-pull from the registry)"
else
  exit 1
fi
info "exporting ${ONLYOFFICE_IMAGE} (${PLATFORM}) -> $OO_TAR ..."
docker tag "$OFFLINE_PLATFORM_IMAGE_REF" "$ONLYOFFICE_IMAGE"
docker save -o "$OO_TAR" "$ONLYOFFICE_IMAGE"

# ---- 5. Export the redis image tar (used by multi-replica / agent-loop run bus) ----
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
REDIS_TAR="$IMAGES_DIR/redis-7-alpine.tar"
if offline_ensure_platform_image "$REDIS_IMAGE" "$PLATFORM"; then
  info "${REDIS_IMAGE} (${PLATFORM}) ready -> ${OFFLINE_PLATFORM_IMAGE_REF} (FORCE_PULL=1 to re-pull from the registry)"
else
  exit 1
fi
info "exporting ${REDIS_IMAGE} (${PLATFORM}) -> $REDIS_TAR ..."
docker tag "$OFFLINE_PLATFORM_IMAGE_REF" "$REDIS_IMAGE"
docker save -o "$REDIS_TAR" "$REDIS_IMAGE"
if ! offline_check_image_tars "$IMAGES_DIR"; then
  err "the packaging result is incomplete, the image tars listed above are missing."
  exit 1
fi

echo
info "Done: packaging complete. Artifacts:"
echo "   $APP_TAR"
echo "   $PG_TAR"
echo "   $OO_TAR"
echo "   $REDIS_TAR"
echo
info "Confirm the customer server architecture, then copy the whole release/ directory to them and run ./install.sh."
warn "If the customer runs Apple Silicon / arm64 servers, repackage with PLATFORM=linux/arm64 ./build.sh ${VERSION}."
