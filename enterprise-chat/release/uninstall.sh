#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — 卸载脚本
#  默认：停止容器并保留数据卷（可随时用 ./install.sh 重新启动）
#  --purge：停止并【删除】所有数据卷（数据库与上传数据永久丢失！）
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "未找到 docker compose"
  exit 1
fi

PURGE=0
for arg in "$@"; do
  [ "$arg" = "--purge" ] && PURGE=1
done

if [ "$PURGE" -eq 1 ]; then
  warn "即将停止并【删除】所有数据卷（数据库与上传数据将永久丢失）..."
  read -r -p "确认删除数据卷? 输入 yes 继续: " ans
  [ "$ans" = "yes" ] || { info "已取消。"; exit 0; }
  $COMPOSE down -v
  info "✅ 已停止并删除容器与数据卷。"
else
  warn "停止容器（保留数据卷，可随时用 ./install.sh 重新启动）..."
  $COMPOSE down
  info "✅ 已停止容器。如需连同数据一起删除，请使用: ./uninstall.sh --purge"
fi
