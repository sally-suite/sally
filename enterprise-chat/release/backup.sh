#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — 备份脚本
#  备份 PostgreSQL 数据库 + 应用数据卷（app-data）
#  输出到 backups/<时间戳>/，默认保留最近 7 份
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

[ -f .env ] || { err "未找到 .env"; exit 1; }
PG_USER="$(grep -E '^POSTGRES_USER=' .env | head -1 | cut -d= -f2)"; PG_USER="${PG_USER:-sally}"
PG_DB="$(grep -E '^POSTGRES_DATABASE=' .env | head -1 | cut -d= -f2)"; PG_DB="${PG_DB:-sallysuite}"

KEEP="${KEEP:-7}"
TS="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$RELEASE_DIR/backups/$TS"
mkdir -p "$BACKUP_DIR"

# ---- 1. 数据库备份 ----
info "备份 PostgreSQL 数据库 ($PG_DB) ..."
if $COMPOSE ps db >/dev/null 2>&1; then
  if $COMPOSE exec -T db pg_dump -U "$PG_USER" "$PG_DB" > "$BACKUP_DIR/db.sql" 2>/dev/null; then
    info "  ✓ 数据库备份: backups/$TS/db.sql"
  else
    warn "  ✗ 数据库备份失败，请检查 db 服务与 .env 中的 POSTGRES_* 配置"
    rm -f "$BACKUP_DIR/db.sql"
  fi
else
  warn "  db 服务未运行，跳过数据库备份。"
fi

# ---- 2. 应用数据卷备份 ----
info "备份应用数据卷 (app-data) ..."
APP_VOL="$($COMPOSE volume ls -q 2>/dev/null | grep "app-data$" | head -1 || true)"
if [ -n "$APP_VOL" ]; then
  if docker run --rm -v "$APP_VOL":/data -v "$BACKUP_DIR":/backup alpine \
      sh -c "tar czf /backup/app-data.tar.gz -C /data ."; then
    info "  ✓ 应用数据备份: backups/$TS/app-data.tar.gz"
  else
    warn "  ✗ 应用数据备份失败"
  fi
else
  warn "  未找到 app-data 卷，跳过。"
fi

# ---- 3. 清理旧备份，仅保留最近 KEEP 份 ----
info "清理超过 ${KEEP} 份的旧备份 ..."
ls -1t "$RELEASE_DIR"/backups 2>/dev/null | tail -n +$((KEEP+1)) | while read -r d; do
  [ -d "$RELEASE_DIR/backups/$d" ] || continue
  rm -rf "$RELEASE_DIR/backups/$d"
  warn "  已删除旧备份: $d"
done

info "✅ 备份完成: backups/$TS"
info "   恢复数据库: ${COMPOSE} exec -T db psql -U $PG_USER $PG_DB < backups/$TS/db.sql"
