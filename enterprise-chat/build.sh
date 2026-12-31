#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise one-shot packaging script for the offline container bundle
#  (run from the enterprise-chat directory)
#
#  Usage (npm passes everything after -- straight through to the script):
#     npm run build                              # defaults from build.conf
#     npm run build -- 1.1.0                     # override the version
#     ICON_SET=office-goht npm run build         # swap the icon set before building
#     PROFILE=arm64 npm run build                # use the arm64 profile
#     PROFILE=arm64 npm run build -- 1.1.0       # arm64 + explicit version
#
#  Config file: build.conf (platform / image names in one place, overridable via env vars)
#  Version source: CLI arg > build.conf > package.json "version" field > 1.0.0
#
#  Artifacts:
#     sally-enterprise-release-v<version>.tar.gz
#     release/images/sally-enterprise-v<version>.tar
#     release/images/postgres-16-alpine.tar
#     release/images/onlyoffice-documentserver-de.tar
#     release/images/redis-7-alpine.tar
#
#  Notes: the actual build reuses release/build.sh (docker build + export of 4 image tars).
#        This script verifies images/ is complete before packaging release/ into the offline
#        delivery bundle. If release/build.sh fails due to the network but postgres/redis/
#        onlyoffice are already cached locally, it falls back to exporting from the cache.
# ============================================================
set -euo pipefail

PLATFORM="${PLATFORM:-linux/amd64}"
VERSION="${1:-}"   # resolved fully after build.conf is loaded (see below)

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RELEASE_DIR="$DIR/release"
IMAGES_DIR="$RELEASE_DIR/images"

# ---- Load the central config file (env vars take precedence over the file) ----
CONF_FILE="$DIR/build.conf"
if [ -f "$CONF_FILE" ]; then
  # shellcheck disable=SC1090
  source "$CONF_FILE"
fi
PLATFORM="${PLATFORM:-linux/amd64}"
# Fallback to the version from package.json when neither CLI arg nor build.conf provides one
PKG_VERSION="$(node -p "require('$DIR/package.json').version" 2>/dev/null | sed 's/^v//' || true)"
VERSION="${1:-${VERSION:-${PKG_VERSION:-1.0.0}}}"
# Icon set (second argument or the ICON_SET env var): empty means no swap, e.g. office-goht
ICON_SET="${2:-${ICON_SET:-}}"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if [ ! -d "$RELEASE_DIR" ]; then
  err "directory not found: $RELEASE_DIR"
  err "make sure you are running from the enterprise-chat directory (the release subdirectory must exist)."
  exit 1
fi

info "target platform: ${PLATFORM}   version: ${VERSION}"

# ---- 0. Clean previous build artifacts so stale image tars cannot slip into the delivery bundle ----
info "cleaning previous build artifacts: $IMAGES_DIR/*.tar"
mkdir -p "$IMAGES_DIR"
rm -f "$IMAGES_DIR"/*.tar

# ---- 0. Swap icons when requested (skipped when ICON_SET is empty) ----
"$DIR/scripts/update-office-icons.sh" "$ICON_SET"

info "building + exporting images (delegating to release/build.sh)..."

# ---- 1. Build and export image tars ----
set +e
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"
ONLYOFFICE_TAR_BASENAME="${ONLYOFFICE_TAR_BASENAME:-onlyoffice-documentserver}"

PLATFORM="$PLATFORM" \
  POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}" \
  REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}" \
  ONLYOFFICE_IMAGE="$ONLYOFFICE_IMAGE" \
  ONLYOFFICE_TAR_BASENAME="$ONLYOFFICE_TAR_BASENAME" \
  "$RELEASE_DIR/build.sh" "$VERSION"
RC=$?
set -e

if [ "$RC" -ne 0 ]; then
  warn "release/build.sh exited with code ${RC}, attempting fallback..."
  APP_TAR="$IMAGES_DIR/sally-enterprise-v${VERSION}.tar"
  OO_TAR="$IMAGES_DIR/${ONLYOFFICE_TAR_BASENAME}.tar"
  REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
  # shellcheck disable=SC1091
  source "$RELEASE_DIR/lib-offline.sh"
  if [ -f "$APP_TAR" ] && offline_find_platform_image_local "postgres:16-alpine" "$PLATFORM"; then
    warn "app image tar was produced; exporting postgres / redis / onlyoffice from the local platform cache instead (no re-pull)."
    docker save -o "$IMAGES_DIR/postgres-16-alpine.tar" "$OFFLINE_PLATFORM_IMAGE_REF"
    if offline_find_platform_image_local "$REDIS_IMAGE" "$PLATFORM"; then
      docker save -o "$IMAGES_DIR/redis-7-alpine.tar" "$OFFLINE_PLATFORM_IMAGE_REF"
    else
      err "no local ${REDIS_IMAGE} (${PLATFORM}) image, cannot export the Redis tar (required for air-gapped delivery)."
      exit "$RC"
    fi
    if offline_find_platform_image_local "$ONLYOFFICE_IMAGE" "$PLATFORM"; then
      docker save -o "$OO_TAR" "$OFFLINE_PLATFORM_IMAGE_REF"
    else
      err "no local ${ONLYOFFICE_IMAGE} (${PLATFORM}) image, cannot export the OnlyOffice tar."
      exit "$RC"
    fi
  else
    err "build failed and no fallback is possible (missing $APP_TAR, or no local postgres:16-alpine image)."
    err "check network / Docker and retry."
    exit "$RC"
  fi
fi

# shellcheck disable=SC1091
source "$RELEASE_DIR/lib-offline.sh"
if ! offline_check_image_tars "$IMAGES_DIR"; then
  err "images/ is incomplete, so no delivery bundle will be produced. Re-run npm run build or release/build.sh."
  exit 1
fi

# ---- 2. Repack the whole release directory as the offline delivery bundle ----
# 交付包名不含版本号：sally-enterprise-linux-amd64.tar.gz
# 这样站点可以用 GitHub 的 releases/latest/download/<asset> 永久链接，发版后无需更新
cd "$DIR"
OUT="sally-enterprise-linux-amd64.tar.gz"
info "packaging offline delivery bundle -> $OUT ..."
rm -f "$OUT"
tar czf "$OUT" release/

info "Packaging complete: $DIR/$OUT"
info "Deliver $OUT to the customer (it contains the 4 image tars under release/images/: app, postgres, redis, onlyoffice)."
