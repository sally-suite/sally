#!/usr/bin/env bash
# Shared helpers for offline release: required image tars + local docker image checks.
# Sourced by install.sh / enterprise-chat/build.sh (do not execute directly).

# Each entry: "glob under images/" "human label"
OFFLINE_REQUIRED_TAR_GLOBS=(
  'sally-enterprise-*.tar|app (sally-enterprise)'
  'postgres-*.tar|PostgreSQL'
  'redis-*.tar|Redis'
  'onlyoffice-*.tar|OnlyOffice Document Server'
)

# Must match release/docker-compose.yml image: fields (after docker load).
OFFLINE_REQUIRED_DOCKER_IMAGES=(
  'sally-enterprise:latest'
  'postgres:16-alpine'
  'redis:7-alpine'
  'onlyoffice/documentserver:latest'
)

offline_check_image_tars() {
  local images_dir="$1"
  local missing=0 entry glob pattern label
  for entry in "${OFFLINE_REQUIRED_TAR_GLOBS[@]}"; do
    pattern="${entry%%|*}"
    label="${entry#*|}"
    glob="${images_dir}/${pattern}"
    # shellcheck disable=SC2086
    if ! compgen -G "$glob" >/dev/null; then
      echo "missing offline image tar: images/${pattern} (${label})" >&2
      missing=1
    fi
  done
  return "$missing"
}

offline_verify_docker_images() {
  local missing=0 ref
  for ref in "${OFFLINE_REQUIRED_DOCKER_IMAGES[@]}"; do
    if ! docker image inspect "$ref" >/dev/null 2>&1; then
      echo "image not found in local Docker: ${ref} (make sure the tar was docker load'ed with the right tag)" >&2
      missing=1
    fi
  done
  return "$missing"
}

offline_assert_images_dir_complete() {
  local images_dir="$1"
  if ! offline_check_image_tars "$images_dir"; then
    echo "the offline delivery bundle is incomplete, so an air-gapped install is not possible. Ask the publisher for a release bundle containing all 4 image tars." >&2
    return 1
  fi
  return 0
}

# ---- Platform-scoped Docker image cache (build on Apple Silicon / multi-arch) ----
# Untagged refs like postgres:16-alpine follow the host default arch (often arm64).
# Offline builds pin PLATFORM=linux/amd64; we keep a stable local tag per image+arch so
# npm run build:amd64 skips docker pull when the correct arch is already present.

offline_platform_cache_tag() {
  local img="$1"
  local platform="$2"
  local arch="${platform#linux/}"
  local safe="${img//\//--}"
  safe="${safe//:/_}"
  echo "sally-offline-cache/${safe}--${arch}"
}

offline_image_ref_matches_platform() {
  local ref="$1"
  local platform="$2"
  local want_os="${platform%%/*}"
  local want_arch="${platform#*/}"
  local got_os got_arch

  if ! docker image inspect --format '{{.Os}} {{.Architecture}}' "$ref" >/dev/null 2>&1; then
    return 1
  fi
  read -r got_os got_arch < <(docker image inspect --format '{{.Os}} {{.Architecture}}' "$ref")
  [ "$got_os" = "$want_os" ] && [ "$got_arch" = "$want_arch" ]
}

offline_manifest_digest_for_platform() {
  local img="$1"
  local platform="$2"
  docker manifest inspect "$img" 2>/dev/null | PLATFORM="$platform" python3 -c '
import json, os, sys
platform = os.environ["PLATFORM"]
os_name, arch = platform.split("/", 1)
try:
    data = json.load(sys.stdin)
except json.JSONDecodeError:
    sys.exit(1)
manifests = data.get("manifests")
if not manifests:
    sys.exit(1)
for m in manifests:
    p = m.get("platform") or {}
    if p.get("os") == os_name and p.get("architecture") == arch:
        d = m.get("digest")
        if d:
            print(d)
            sys.exit(0)
sys.exit(1)
' 2>/dev/null || true
}

# Sets OFFLINE_PLATFORM_IMAGE_REF when a local image for PLATFORM exists. Return 0 = found.
offline_find_platform_image_local() {
  local img="$1"
  local platform="$2"
  local cache digest

  OFFLINE_PLATFORM_IMAGE_REF=""
  cache="$(offline_platform_cache_tag "$img" "$platform")"

  if offline_image_ref_matches_platform "$cache" "$platform"; then
    OFFLINE_PLATFORM_IMAGE_REF="$cache"
    return 0
  fi

  if offline_image_ref_matches_platform "$img" "$platform"; then
    docker tag "$img" "$cache" >/dev/null
    OFFLINE_PLATFORM_IMAGE_REF="$cache"
    return 0
  fi

  # Last-resort fallback queries the registry manifest (network access to docker.io).
  # Default mode is offline-first: skip it entirely. Only FORCE_PULL=1 allows registry lookups.
  if [ "${FORCE_PULL:-0}" = "1" ]; then
    digest="$(offline_manifest_digest_for_platform "$img" "$platform")"
    if [ -n "$digest" ] && docker image inspect "$digest" >/dev/null 2>&1; then
      docker tag "$digest" "$cache" >/dev/null
      OFFLINE_PLATFORM_IMAGE_REF="$cache"
      return 0
    fi
  fi

  return 1
}

# Local-first: reuse the platform cache tag when present. The registry is only
# touched with FORCE_PULL=1; otherwise a missing image is a hard error telling
# the caller how to opt in to network access. Always sets OFFLINE_PLATFORM_IMAGE_REF.
offline_ensure_platform_image() {
  local img="$1"
  local platform="$2"
  local cache

  cache="$(offline_platform_cache_tag "$img" "$platform")"
  OFFLINE_PLATFORM_IMAGE_REF="$cache"

  if [ "${FORCE_PULL:-0}" = "1" ]; then
    if ! docker pull --platform="$platform" "$img"; then
      return 1
    fi
    if offline_image_ref_matches_platform "$img" "$platform"; then
      docker tag "$img" "$cache" >/dev/null
    else
      local digest
      digest="$(offline_manifest_digest_for_platform "$img" "$platform")"
      if [ -z "$digest" ] || ! docker image inspect "$digest" >/dev/null 2>&1; then
        echo "${platform} image still not found after pulling ${img} (check Docker / network)" >&2
        return 1
      fi
      docker tag "$digest" "$cache" >/dev/null
    fi
    OFFLINE_PLATFORM_IMAGE_REF="$cache"
    return 0
  fi

  if offline_find_platform_image_local "$img" "$platform"; then
    return 0
  fi

  echo "offline-first: no local ${img} (${platform}) image and registry access is disabled by default." >&2
  echo "  opt in to network access: FORCE_PULL=1, or pre-pull it once: docker pull --platform=${platform} ${img}" >&2
  return 1
}

# Parse the Dockerfile's NODE_VERSION ARG and echo the FROM base image tag, so the
# build scripts can offline-check the base image before `docker build` (BuildKit
# would otherwise silently pull it from docker.io when the local tag mismatches).
offline_app_base_image() {
  local dockerfile="$1"
  local ver
  ver="$(grep -E '^ARG NODE_VERSION=' "$dockerfile" | head -n1 | cut -d'=' -f2 | tr -d '[:space:]')"
  echo "node:${ver:-26.12.1}-alpine"
}