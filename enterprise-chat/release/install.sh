#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — 离线一键安装脚本
#  适用：客户服务器已安装 Docker，内网/离线环境
#  用法：./install.sh
#  前置：images/ 下 4 个镜像 tar（app / postgres / redis / onlyoffice）
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"

# shellcheck disable=SC1091
source "$RELEASE_DIR/lib-offline.sh"

# 固定 compose 项目名，保证卷/网络/容器名稳定
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

# ---- 0. 检测 Docker ----
if ! command -v docker >/dev/null 2>&1; then
  err "未检测到 Docker。请先在服务器安装 Docker（docker-ce）后重试。"
  exit 1
fi

# ---- 0.1 检测 docker compose ----
if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "未检测到 docker compose。请安装 Docker Compose v2 插件后重试。"
  err "参考: https://docs.docker.com/compose/install/linux/"
  exit 1
fi
info "使用 Docker Compose: ${COMPOSE}"

# ---- 1. 加载镜像 ----
IMAGES_DIR="$RELEASE_DIR/images"
offline_assert_images_dir_complete "$IMAGES_DIR" || {
  err "详见 release/README.md「交付物清单」。"
  exit 1
}

load_images() {
  local count=0 tarball
  for tarball in \
    "$IMAGES_DIR"/sally-enterprise-*.tar \
    "$IMAGES_DIR"/postgres-*.tar \
    "$IMAGES_DIR"/redis-*.tar \
    "$IMAGES_DIR"/onlyoffice-*.tar; do
    [ -f "$tarball" ] || continue
    info "加载镜像: $(basename "$tarball")"
    docker load -i "$tarball" >/dev/null || { err "加载 $(basename "$tarball") 失败"; exit 1; }
    count=$((count+1))
  done
  if [ "$count" -lt 4 ]; then
    err "应加载 4 个镜像 tar，实际加载 ${count} 个。请检查 images/ 目录。"
    exit 1
  fi
}
load_images

if ! offline_verify_docker_images; then
  err "镜像加载后 tag 校验失败（见上方列表）。"
  exit 1
fi
info "离线镜像齐全（app / postgres / redis / onlyoffice）。"

# ---- 2. 生成 .env（仅首次） ----
if [ ! -f .env ]; then
  info "未找到 .env，正在从 .env.example 生成并自动填充随机密钥..."
  cp .env.example .env

  if command -v openssl >/dev/null 2>&1; then
    gen_hex(){ openssl rand -hex "$1"; }
    gen_alnum(){ openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  else
    # openssl 不可用时的退化实现
    gen_hex(){ head -c "$(($1/2))" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
    gen_alnum(){ head -c "$1" /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  fi

  set_env(){
    local key="$1" value="$2"
    if grep -q "^${key}=" .env; then
      sed -i.bak "s|^${key}=.*|${key}=${value}|" .env
      rm -f .env.bak
    else
      printf '\n%s=%s\n' "$key" "$value" >> .env
    fi
  }

  set_env POSTGRES_PASSWORD      "$(gen_hex 16)"
  set_env JWT_SECRET             "$(gen_hex 32)"
  set_env ADMIN_PASSWORD         "$(gen_alnum 16)"
  set_env ONLYOFFICE_JWT_SECRET  "$(gen_hex 32)"

  warn "已自动生成随机密码。请确认 .env 中的 ADMIN_EMAILS（管理员邮箱）无误后继续。"
else
  info "检测到已有 .env，跳过生成。"
fi

# ---- 3. 启动 ----
info "启动服务（内网模式，不拉取远程镜像）..."
$COMPOSE up -d --pull never

# ---- 4. 健康检查 ----
PORT_VAL="$(grep -E '^PORT=' .env 2>/dev/null | head -1 | cut -d= -f2)"
PORT_VAL="${PORT_VAL:-3000}"
OO_PORT_VAL="$(grep -E '^ONLYOFFICE_PORT=' .env 2>/dev/null | head -1 | cut -d= -f2)"
OO_PORT_VAL="${OO_PORT_VAL:-8000}"

check_ready(){
  local url="http://127.0.0.1:${PORT_VAL}/health"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 3 "$url" >/dev/null 2>&1
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 3 -O /dev/null "$url" >/dev/null 2>&1
  else
    return 1
  fi
}

info "等待服务就绪（端口 $PORT_VAL，最多 150 秒）..."
READY=0
for _ in $(seq 1 30); do
  if check_ready; then READY=1; break; fi
  sleep 5
done

ADMIN_EMAIL="$(grep -E '^ADMIN_EMAILS=' .env 2>/dev/null | head -1 | cut -d= -f2)"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"

echo
if [ "$READY" -eq 1 ]; then
  info "✅ Sally Enterprise 部署成功！"
  echo -e "   访问地址: ${C_GREEN}http://<本机内网IP>:${PORT_VAL}${C_NC}"
  echo -e "   管理后台: ${C_GREEN}http://<本机内网IP>:${PORT_VAL}/admin${C_NC}"
  echo -e "   OnlyOffice: ${C_GREEN}http://<本机内网IP>:${OO_PORT_VAL}/welcome/${C_NC}（请将 .env 的 ONLYOFFICE_URL 改为同地址根路径，无尾斜杠）"
  echo -e "   管理员邮箱: ${C_GREEN}${ADMIN_EMAIL}${C_NC}（密码见 .env 的 ADMIN_PASSWORD）"
  echo -e "   提示: 如需开放注册，保持 .env 的 ENABLE_REGIST=true"
  echo -e "   提示: Developer Edition 需挂载 license.lic，见 release/README.md"
else
  err "服务未在预期时间内就绪。请查看日志定位问题："
  err "   ${COMPOSE} logs app"
  err "   ${COMPOSE} logs db"
  exit 1
fi
