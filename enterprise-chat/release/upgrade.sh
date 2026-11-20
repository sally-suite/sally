#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — 升级脚本
#  用法：
#     ./upgrade.sh                          # 加载 images/ 下所有新镜像并重建
#     ./upgrade.sh /path/to/new-app.tar     # 只加载指定镜像 tar 并重建
#  说明：数据保存在卷（pg-data / app-data）中，升级不会丢失数据
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "未找到 docker compose"
  exit 1
fi

[ -f .env ] || { err "未找到 .env，请先运行 ./install.sh。"; exit 1; }

TARBALL="${1:-}"
if [ -n "$TARBALL" ]; then
  [ -f "$TARBALL" ] || { err "镜像 tar 不存在: $TARBALL"; exit 1; }
  info "加载镜像: $TARBALL"
  docker load -i "$TARBALL"
else
  info "加载 images/ 目录下所有镜像 tar ..."
  local_loaded=0
  for t in images/*.tar; do
    if [ -f "$t" ]; then
      info "加载镜像: $(basename "$t")"
      docker load -i "$t"
      local_loaded=1
    fi
  done
  if [ "$local_loaded" -eq 0 ]; then
    err "images/ 下没有镜像 tar。可带参数指定: ./upgrade.sh /path/to/app.tar"
    exit 1
  fi
fi

info "重建容器（数据卷保留，不丢失数据；内网不拉取远程镜像）..."
$COMPOSE up -d --pull never

info "✅ 升级完成。可通过 ${COMPOSE} ps 或访问 /health 确认服务状态。"
