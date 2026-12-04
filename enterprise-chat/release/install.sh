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

use_interactive_passwords=0

# ---- 2. 生成 .env（仅首次） ----
if [ ! -f .env ]; then
  info "未找到 .env，正在从 .env.example 生成..."
  ENV_BOOTSTRAP="$(mktemp "${RELEASE_DIR}/.env.bootstrap.XXXXXX")"
  cp .env.example "$ENV_BOOTSTRAP"
  trap 'rm -f "${ENV_BOOTSTRAP:-}"' EXIT INT TERM

  if command -v openssl >/dev/null 2>&1; then
    gen_hex(){ openssl rand -hex "$1"; }
    gen_alnum(){ openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  else
    # openssl 不可用时的退化实现
    gen_hex(){ head -c "$(($1/2))" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
    gen_alnum(){ head -c "$1" /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  fi

  # 值可含特殊字符；避免 sed 转义问题
  set_env(){
    local key="$1" value="$2"
    local tmp
    tmp="$(mktemp)"
    awk -v k="$key" -v v="$value" '
      BEGIN { found = 0 }
      $0 ~ "^" k "=" { print k "=" v; found = 1; next }
      { print }
      END { if (!found) print k "=" v }
    ' "$ENV_BOOTSTRAP" >"$tmp"
    mv "$tmp" "$ENV_BOOTSTRAP"
  }

  MIN_ADMIN_PASSWORD_LEN="${MIN_ADMIN_PASSWORD_LEN:-8}"
  MIN_POSTGRES_PASSWORD_LEN="${MIN_POSTGRES_PASSWORD_LEN:-8}"

  prompt_password_twice() {
    local label="$1" min_len="$2"
    local a="" b=""
    while true; do
      printf '%s' "$label" >&2
      read -r -s a </dev/tty
      echo >&2
      if [ "${#a}" -lt "$min_len" ]; then
        warn "密码至少 ${min_len} 位，请重试。"
        continue
      fi
      printf '请再次输入以确认: ' >&2
      read -r -s b </dev/tty
      echo >&2
      if [ "$a" != "$b" ]; then
        warn "两次输入不一致，请重试。"
        continue
      fi
      printf '%s' "$a"
      return 0
    done
  }

  prompt_password_optional() {
    local label="$1" min_len="$2"
    local a=""
    printf '%s' "$label" >&2
    read -r -s a </dev/tty
    echo >&2
    if [ -z "$a" ]; then
      return 1
    fi
    if [ "${#a}" -lt "$min_len" ]; then
      warn "密码至少 ${min_len} 位，将改为自动生成。"
      return 1
    fi
    printf '%s' "$a"
    return 0
  }

  use_interactive_passwords=0
  if [ "${INSTALL_NONINTERACTIVE:-}" != "1" ] && [ "${INSTALL_AUTO_PASSWORDS:-}" != "1" ] && [ -t 0 ] && [ -r /dev/tty ]; then
    use_interactive_passwords=1
  fi

  POSTGRES_PASSWORD_VAL=""
  ADMIN_PASSWORD_VAL=""

  if [ "$use_interactive_passwords" -eq 1 ]; then
    echo
    ADMIN_EMAIL_PREVIEW="$(grep -E '^ADMIN_EMAILS=' "$ENV_BOOTSTRAP" 2>/dev/null | head -1 | cut -d= -f2-)"
    ADMIN_EMAIL_PREVIEW="${ADMIN_EMAIL_PREVIEW:-admin@example.com}"
    info "请设置安装密码（输入不回显）。JWT / OnlyOffice 密钥仍将自动生成。"
    warn "当前管理员邮箱（ADMIN_EMAILS）: ${ADMIN_EMAIL_PREVIEW}"
    warn "若要修改邮箱：按 Ctrl+C 退出，编辑 .env.example 或准备好自定义 .env 后再运行 install.sh。"
    printf '按 Enter 继续设置密码… ' >&2
    read -r _ </dev/tty
    echo
    ADMIN_PASSWORD_VAL="$(prompt_password_twice "管理员登录密码（ADMIN_PASSWORD，至少 ${MIN_ADMIN_PASSWORD_LEN} 位）: " "$MIN_ADMIN_PASSWORD_LEN")"
    if POSTGRES_PASSWORD_VAL="$(prompt_password_optional "数据库密码 POSTGRES_PASSWORD（至少 ${MIN_POSTGRES_PASSWORD_LEN} 位，直接回车则自动生成）: " "$MIN_POSTGRES_PASSWORD_LEN")"; then
      :
    else
      POSTGRES_PASSWORD_VAL="$(gen_hex 16)"
      info "已自动生成数据库密码（见 .env 的 POSTGRES_PASSWORD）。"
    fi
  else
    if [ "${INSTALL_NONINTERACTIVE:-}" = "1" ] || [ "${INSTALL_AUTO_PASSWORDS:-}" = "1" ]; then
      info "非交互模式：全部为随机密钥（INSTALL_NONINTERACTIVE 或 INSTALL_AUTO_PASSWORDS）。"
    else
      warn "当前非交互终端，无法提示输入密码；已自动生成随机密码（见 .env）。"
      warn "如需自行指定密码：在可交互终端运行 ./install.sh，或安装前编辑 .env。"
    fi
    POSTGRES_PASSWORD_VAL="$(gen_hex 16)"
    ADMIN_PASSWORD_VAL="$(gen_alnum 16)"
  fi

  set_env POSTGRES_PASSWORD      "$POSTGRES_PASSWORD_VAL"
  set_env JWT_SECRET             "$(gen_hex 32)"
  set_env ADMIN_PASSWORD         "$ADMIN_PASSWORD_VAL"
  set_env ONLYOFFICE_JWT_SECRET  "$(gen_hex 32)"

  # Browser-facing URLs: prefer detected LAN IP over localhost when possible.
  PORT_BOOT="$(grep -E '^PORT=' "$ENV_BOOTSTRAP" 2>/dev/null | head -1 | cut -d= -f2)"
  PORT_BOOT="${PORT_BOOT:-3000}"
  OO_PORT_BOOT="$(grep -E '^ONLYOFFICE_PORT=' "$ENV_BOOTSTRAP" 2>/dev/null | head -1 | cut -d= -f2)"
  OO_PORT_BOOT="${OO_PORT_BOOT:-8000}"
  HOST_IP=""
  if command -v hostname >/dev/null 2>&1; then
    HOST_IP="$(hostname -I 2>/dev/null | awk '{for(i=1;i<=NF;i++) if ($i !~ /^127\./) { print $i; exit }}')"
  fi
  if [ -z "$HOST_IP" ] && command -v ip >/dev/null 2>&1; then
    HOST_IP="$(ip -4 route get 1.0.0.0 2>/dev/null | awk '{for(i=1;i<=NF;i++) if ($i=="src") { print $(i+1); exit }}')"
  fi
  if [ -n "$HOST_IP" ]; then
    set_env DOMAIN_NAME     "http://${HOST_IP}:${PORT_BOOT}"
    set_env ONLYOFFICE_URL  "http://${HOST_IP}:${OO_PORT_BOOT}"
    info "已根据本机 IP 设置 DOMAIN_NAME / ONLYOFFICE_URL（${HOST_IP}）。"
  else
    warn "未能检测内网 IP，保留 .env.example 中的 localhost；局域网访问时请改为实际 IP。"
  fi

  if [ "$use_interactive_passwords" -eq 1 ]; then
    info "管理员密码已写入 .env（ADMIN_PASSWORD），请妥善保管。"
  else
    warn "请尽快查看并保管 .env 中的 ADMIN_PASSWORD / POSTGRES_PASSWORD。"
  fi

  mv "$ENV_BOOTSTRAP" .env
  rm -f "$ENV_BOOTSTRAP"
  trap - EXIT INT TERM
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

check_onlyoffice_ready() {
  local url="http://127.0.0.1:${OO_PORT_VAL}/healthcheck"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 5 "$url" 2>/dev/null | grep -qx true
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

OO_READY=0
if [ "$READY" -eq 1 ]; then
  info "等待 OnlyOffice Document Server（端口 $OO_PORT_VAL，最多 300 秒）..."
  for _ in $(seq 1 60); do
    if check_onlyoffice_ready; then OO_READY=1; break; fi
    sleep 5
  done
fi

ADMIN_EMAIL="$(grep -E '^ADMIN_EMAILS=' .env 2>/dev/null | head -1 | cut -d= -f2)"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"

echo
if [ "$READY" -eq 1 ]; then
  info "✅ Sally Enterprise 部署成功！"
  DOMAIN_PREVIEW="$(grep -E '^DOMAIN_NAME=' .env 2>/dev/null | head -1 | cut -d= -f2-)"
  OO_URL_PREVIEW="$(grep -E '^ONLYOFFICE_URL=' .env 2>/dev/null | head -1 | cut -d= -f2-)"
  echo -e "   访问地址: ${C_GREEN}${DOMAIN_PREVIEW:-http://<本机内网IP>:${PORT_VAL}}${C_NC}"
  echo -e "   管理后台: ${C_GREEN}${DOMAIN_PREVIEW:-http://<本机内网IP>:${PORT_VAL}}/admin${C_NC}"
  echo -e "   OnlyOffice: ${C_GREEN}${OO_URL_PREVIEW:-http://<本机内网IP>:${OO_PORT_VAL}}${C_NC}/welcome/"
  if [ "$OO_READY" -eq 1 ]; then
    echo -e "   OnlyOffice 健康检查: ${C_GREEN}通过${C_NC}"
  else
    warn "OnlyOffice 尚未通过 healthcheck，编辑器可能暂时空白；可执行: curl -fsS http://127.0.0.1:${OO_PORT_VAL}/healthcheck"
  fi
  echo -e "   管理员邮箱: ${C_GREEN}${ADMIN_EMAIL}${C_NC}"
  if [ -f .env ] && grep -q '^ADMIN_PASSWORD=' .env 2>/dev/null; then
    if [ "$use_interactive_passwords" -eq 1 ]; then
      echo -e "   管理员密码: ${C_GREEN}安装时您设置的密码${C_NC}（亦可在 .env 的 ADMIN_PASSWORD 查看）"
    else
      echo -e "   管理员密码: 见 .env 的 ${C_GREEN}ADMIN_PASSWORD${C_NC}"
    fi
  fi
  echo -e "   提示: 如需开放注册，保持 .env 的 ENABLE_REGIST=true"
  echo -e "   提示: 默认 OnlyOffice 为开源社区版；开发者版需 license.lic，见 release/README.md"
else
  err "服务未在预期时间内就绪。请查看日志定位问题："
  err "   ${COMPOSE} logs app"
  err "   ${COMPOSE} logs db"
  exit 1
fi
