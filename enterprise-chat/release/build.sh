#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — 发布方一键打包脚本（在有网络的构建机运行）
#  用法：
#     ./build.sh 1.0.0                 # 默认构建 x86_64 (linux/amd64)
#     PLATFORM=linux/arm64 ./build.sh 1.0.0   # 构建 arm64
#  产物：
#     release/images/sally-enterprise-v<版本>.tar
#     release/images/postgres-16-alpine.tar
#     release/images/redis-7-alpine.tar
#     release/images/onlyoffice-documentserver-de.tar
#  说明：app 镜像统一打为 sally-enterprise:latest（与 docker-compose.yml
#        的 image 一致），版本号仅体现在 tar 文件名与参考 tag 上。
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
  echo "用法: $0 <版本号>  例如 ./build.sh 1.0.0" >&2
  exit 1
fi
VERSION="${VERSION#v}"   # 允许传入 v1.0.0，统一去掉前导 v

# 默认架构为 x86_64（最常见）；Apple Silicon 上交叉构建 amd64 也依赖 --platform。
# 强制用 --platform，避免误产 arm64 镜像发给 x86 服务器。
PLATFORM="${PLATFORM:-linux/amd64}"

# 可从 enterprise-chat/build.conf 覆盖（release/build.sh 被根 build.sh 调用时由父进程 export）
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver:latest}"
ONLYOFFICE_TAR_BASENAME="${ONLYOFFICE_TAR_BASENAME:-onlyoffice-documentserver}"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

# 提示确认目标架构（防止发错）
HOST_ARCH="$(uname -m)"
info "构建平台: ${PLATFORM}   (本机架构: ${HOST_ARCH})"
if [ "$PLATFORM" = "linux/arm64" ] && [ "$HOST_ARCH" = "x86_64" ]; then
  warn "在本机(x86_64)构建 arm64 镜像需开启 Docker 的 qemu/binfmt 支持。"
fi
if [ "$PLATFORM" = "linux/amd64" ] && [ "$HOST_ARCH" = "arm64" ]; then
  warn "在本机(Apple Silicon/arm64)交叉构建 x86_64 镜像，请确认 Docker 已开启模拟支持。"
fi

# ---- 1. 构建 app 镜像（打 latest 以匹配 compose）----
info "构建 app 镜像 (${PLATFORM}) -> sally-enterprise:latest ..."
info "构建上下文: ${MONOREPO_ROOT}  (Dockerfile: enterprise-chat/Dockerfile)"
docker build --platform="$PLATFORM" \
  -f "$ENTERPRISE_DIR/Dockerfile" \
  -t sally-enterprise:latest \
  "$MONOREPO_ROOT"

# 保留一个带版本的参考 tag（便于本地识别，不用于 compose）
docker tag sally-enterprise:latest "sally-enterprise:v${VERSION}"

# ---- 2. 导出 app 镜像 tar（保存 latest，与 compose 的 image 匹配）----
mkdir -p "$IMAGES_DIR"
APP_TAR="$IMAGES_DIR/sally-enterprise-v${VERSION}.tar"
info "导出 app 镜像 -> $APP_TAR ..."
docker save -o "$APP_TAR" sally-enterprise:latest

# ---- 3. 导出 postgres 镜像 tar ----
# 使用 sally-offline-cache/* 按平台缓存，避免 tag 指向本机 arm64 时误判缺少 amd64。
# 强制重新拉取: FORCE_PULL=1 ./build.sh <版本>
PG_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
PG_TAR="$IMAGES_DIR/postgres-16-alpine.tar"
if [ "${FORCE_PULL:-0}" = "1" ] || ! offline_find_platform_image_local "$PG_IMAGE" "$PLATFORM"; then
  if [ "${FORCE_PULL:-0}" != "1" ] && docker image inspect --format='ok' "$PG_IMAGE" >/dev/null 2>&1; then
    warn "本地 ${PG_IMAGE} tag 与 ${PLATFORM} 不一致或仅有其他架构，将拉取 ${PLATFORM} …"
  fi
  info "拉取 $PG_IMAGE (${PLATFORM}) ..."
  offline_ensure_platform_image "$PG_IMAGE" "$PLATFORM" || exit 1
else
  info "本地已存在 ${PG_IMAGE}（${PLATFORM}），跳过拉取 -> ${OFFLINE_PLATFORM_IMAGE_REF}（FORCE_PULL=1 强制重拉）"
fi
info "导出 ${PG_IMAGE} (${PLATFORM}) -> $PG_TAR ..."
docker save -o "$PG_TAR" "$OFFLINE_PLATFORM_IMAGE_REF"

# ---- 4. 导出 OnlyOffice Document Server 镜像 tar ----
OO_TAR="$IMAGES_DIR/${ONLYOFFICE_TAR_BASENAME}.tar"
if [ "${FORCE_PULL:-0}" = "1" ] || ! offline_find_platform_image_local "$ONLYOFFICE_IMAGE" "$PLATFORM"; then
  if [ "${FORCE_PULL:-0}" != "1" ] && docker image inspect --format='ok' "$ONLYOFFICE_IMAGE" >/dev/null 2>&1; then
    warn "本地 ${ONLYOFFICE_IMAGE} tag 与 ${PLATFORM} 不一致，将拉取 ${PLATFORM} …"
  fi
  info "拉取 ${ONLYOFFICE_IMAGE} (${PLATFORM}) ..."
  offline_ensure_platform_image "$ONLYOFFICE_IMAGE" "$PLATFORM" || exit 1
else
  info "本地已存在 ${ONLYOFFICE_IMAGE}（${PLATFORM}），跳过拉取 -> ${OFFLINE_PLATFORM_IMAGE_REF}"
fi
info "导出 ${ONLYOFFICE_IMAGE} (${PLATFORM}) -> $OO_TAR ..."
docker save -o "$OO_TAR" "$OFFLINE_PLATFORM_IMAGE_REF"

# ---- 5. 导出 redis 镜像 tar（多副本 / agent-loop run bus 用）----
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
REDIS_TAR="$IMAGES_DIR/redis-7-alpine.tar"
if [ "${FORCE_PULL:-0}" = "1" ] || ! offline_find_platform_image_local "$REDIS_IMAGE" "$PLATFORM"; then
  if [ "${FORCE_PULL:-0}" != "1" ] && docker image inspect --format='ok' "$REDIS_IMAGE" >/dev/null 2>&1; then
    warn "本地 ${REDIS_IMAGE} tag 与 ${PLATFORM} 不一致，将拉取 ${PLATFORM} …"
  fi
  info "拉取 $REDIS_IMAGE (${PLATFORM}) ..."
  offline_ensure_platform_image "$REDIS_IMAGE" "$PLATFORM" || exit 1
else
  info "本地已存在 ${REDIS_IMAGE}（${PLATFORM}），跳过拉取 -> ${OFFLINE_PLATFORM_IMAGE_REF}"
fi
info "导出 ${REDIS_IMAGE} (${PLATFORM}) -> $REDIS_TAR ..."
docker save -o "$REDIS_TAR" "$OFFLINE_PLATFORM_IMAGE_REF"
if ! offline_check_image_tars "$IMAGES_DIR"; then
  err "打包结果不完整，缺少上述镜像 tar。"
  exit 1
fi

echo
info "✅ 打包完成！产物位于:"
echo "   $APP_TAR"
echo "   $PG_TAR"
echo "   $OO_TAR"
echo "   $REDIS_TAR"
echo
info "请确认客户服务器架构后，将整个 release/ 目录拷给客户，执行 ./install.sh。"
warn "若客户是 Apple Silicon / arm64 服务器，请用 PLATFORM=linux/arm64 ./build.sh ${VERSION} 重新打包。"
