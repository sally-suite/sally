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
  'onlyoffice/documentserver-de:latest'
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
      echo "缺少离线镜像 tar: images/${pattern}（${label}）" >&2
      missing=1
    fi
  done
  return "$missing"
}

offline_verify_docker_images() {
  local missing=0 ref
  for ref in "${OFFLINE_REQUIRED_DOCKER_IMAGES[@]}"; do
    if ! docker image inspect "$ref" >/dev/null 2>&1; then
      echo "本地 Docker 未找到镜像: ${ref}（请确认 tar 已 docker load 且 tag 正确）" >&2
      missing=1
    fi
  done
  return "$missing"
}

offline_assert_images_dir_complete() {
  local images_dir="$1"
  if ! offline_check_image_tars "$images_dir"; then
    echo "离线交付包不完整，无法在内网安装。请向发布方索取包含 4 个镜像 tar 的 release 包。" >&2
    return 1
  fi
  return 0
}