#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise 容器离线包一键打包脚本（在 enterprise-chat 目录运行）
#
#  用法（npm 会把 -- 之后的参数原样传给脚本）:
#     npm run build                              # 按配置文件 build.conf 默认配置
#     npm run build -- 1.1.0                     # 覆盖版本号
#     ICON_SET=office-goht npm run build         # 构建前替换图标集
#     PROFILE=arm64 npm run build                # 使用 arm64 预设
#     PROFILE=arm64 npm run build -- 1.1.0       # arm64 + 指定版本
#
#  配置文件: build.conf（版本/平台/镜像名等集中管理，环境变量可覆盖）
#
#  产物:
#     sally-enterprise-release-v<版本>.tar.gz
#     release/images/sally-enterprise-v<版本>.tar
#     release/images/postgres-16-alpine.tar
#     release/images/onlyoffice-documentserver-de.tar
#     release/images/redis-7-alpine.tar
#
#  说明: 实际构建复用 release/build.sh（该脚本负责 docker build 镜像 +
#        导出 app/postgres/onlyoffice 镜像 tar），本脚本在完成后把整个 release/
#        目录重新压缩成离线交付包。若 release/build.sh 因网络问题拉取
#        postgres 失败，但本地已有 postgres:16-alpine 缓存，则自动降级
#        用缓存导出。
# ============================================================
set -euo pipefail

PLATFORM="${PLATFORM:-linux/amd64}"
VERSION="${1:-1.0.0}"
VERSION="${VERSION#v}"   # 允许传 v1.0.0，统一去掉前导 v

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RELEASE_DIR="$DIR/release"
IMAGES_DIR="$RELEASE_DIR/images"

# ---- 加载集中配置文件（环境变量优先于配置文件）----
CONF_FILE="$DIR/build.conf"
if [ -f "$CONF_FILE" ]; then
  # shellcheck disable=SC1090
  source "$CONF_FILE"
fi
PLATFORM="${PLATFORM:-linux/amd64}"
VERSION="${1:-${VERSION:-1.0.0}}"
# 图标集（第二个参数或 ICON_SET 环境变量）: 为空不替换，如 office-goht
ICON_SET="${2:-${ICON_SET:-}}"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if [ ! -d "$RELEASE_DIR" ]; then
  err "未找到目录: $RELEASE_DIR"
  err "请确认在 enterprise-chat 目录下运行（release 子目录应存在）。"
  exit 1
fi

info "打包平台: ${PLATFORM}   版本: ${VERSION}"

# ---- 0. 清理历史构建产物，避免旧版本镜像 tar 混入交付包 ----
info "清理历史构建产物: $IMAGES_DIR/*.tar"
mkdir -p "$IMAGES_DIR"
rm -f "$IMAGES_DIR"/*.tar

# ---- 0. 按需替换图标（ICON_SET 为空则跳过）----
"$DIR/scripts/update-office-icons.sh" "$ICON_SET"

info "构建 + 导出镜像（调用 release/build.sh）..."

# ---- 1. 构建并导出镜像 tar ----
set +e
ONLYOFFICE_IMAGE="${ONLYOFFICE_IMAGE:-onlyoffice/documentserver-de:latest}"
ONLYOFFICE_TAR_BASENAME="${ONLYOFFICE_TAR_BASENAME:-onlyoffice-documentserver-de}"

PLATFORM="$PLATFORM" \
  ONLYOFFICE_IMAGE="$ONLYOFFICE_IMAGE" \
  ONLYOFFICE_TAR_BASENAME="$ONLYOFFICE_TAR_BASENAME" \
  "$RELEASE_DIR/build.sh" "$VERSION"
RC=$?
set -e

if [ "$RC" -ne 0 ]; then
  warn "release/build.sh 退出码 ${RC}，尝试降级处理……"
  APP_TAR="$IMAGES_DIR/sally-enterprise-v${VERSION}.tar"
  OO_TAR="$IMAGES_DIR/${ONLYOFFICE_TAR_BASENAME}.tar"
  if [ -f "$APP_TAR" ] && docker image inspect postgres:16-alpine >/dev/null 2>&1; then
    warn "app 镜像 tar 已生成；postgres / onlyoffice 改用本地缓存导出（不重新拉取）。"
    docker save -o "$IMAGES_DIR/postgres-16-alpine.tar" postgres:16-alpine
    if docker image inspect "$ONLYOFFICE_IMAGE" >/dev/null 2>&1; then
      docker save -o "$OO_TAR" "$ONLYOFFICE_IMAGE"
    else
      err "本地无 ${ONLYOFFICE_IMAGE} 镜像，无法导出 OnlyOffice tar。"
      exit "$RC"
    fi
  else
    err "构建失败，且无法降级（缺少 $APP_TAR 或本地无 postgres:16-alpine 镜像）。"
    err "请检查网络 / Docker 后重试。"
    exit "$RC"
  fi
fi

# ---- 2. 重新打整个 release 目录为离线交付包 ----
cd "$DIR"
OUT="sally-enterprise-release-v${VERSION}.tar.gz"
info "打包离线交付包 -> $OUT ..."
rm -f "$OUT"
tar czf "$OUT" release/

info "✅ 打包完成: $DIR/$OUT"
info "请将 $OUT 交付给客户（内含 release/images/ 下的 app、postgres、onlyoffice 镜像 tar）。"
