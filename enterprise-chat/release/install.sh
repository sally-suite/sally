#!/usr/bin/env bash
# ============================================================
#  Sally Enterprise — one-shot offline install script
#  For: customer servers with Docker already installed, in an air-gapped/offline environment
#  Usage: ./install.sh
#  Requires: 4 image tars under images/ (app / postgres / redis / onlyoffice)
# ============================================================
set -euo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$RELEASE_DIR"

# shellcheck disable=SC1091
source "$RELEASE_DIR/lib-offline.sh"

# Pin the compose project name so volume/network/container names stay stable
export COMPOSE_PROJECT_NAME=sally-enterprise

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_NC='\033[0m'
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

# ---- 0. Detect Docker ----
if ! command -v docker >/dev/null 2>&1; then
  err "Docker not detected. Install Docker (docker-ce) on the server first and retry."
  exit 1
fi

# ---- 0.1 Detect docker compose ----
if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  err "docker compose not detected. Install the Docker Compose v2 plugin and retry."
  err "Reference: https://docs.docker.com/compose/install/linux/"
  exit 1
fi
info "using Docker Compose: ${COMPOSE}"

# ---- 1. Load images ----
# After install-online.sh pulls from ACR and retags, it calls this script with
# IMAGES_ALREADY_LOADED=1 to skip tar loading.
if [ "${IMAGES_ALREADY_LOADED:-0}" = "1" ]; then
  info "images were already prepared by the online pull (IMAGES_ALREADY_LOADED=1), skipping the images/ load."
else
  IMAGES_DIR="$RELEASE_DIR/images"
  offline_assert_images_dir_complete "$IMAGES_DIR" || {
    err "see the delivery manifest section in release/README.md."
    exit 1
  }

  # docker save records only the refs passed on its command line, so older
  # bundles may carry internal build-cache tags (e.g. sally-offline-cache/*)
  # that docker-compose.yml does not reference. After each load, retag to the
  # compose-facing ref when the tar carried a different tag.
  # NOTE: OFFLINE_REQUIRED_TAR_GLOBS[i] and OFFLINE_REQUIRED_DOCKER_IMAGES[i]
  # (from lib-offline.sh) must stay in the same order.
  load_images() {
    local count=0 i entry glob tarball expected loaded
    for i in "${!OFFLINE_REQUIRED_TAR_GLOBS[@]}"; do
      entry="${OFFLINE_REQUIRED_TAR_GLOBS[$i]}"
      glob="$IMAGES_DIR/${entry%%|*}"
      expected="${OFFLINE_REQUIRED_DOCKER_IMAGES[$i]:-}"
      for tarball in "$glob"; do
        [ -f "$tarball" ] || continue
        info "loading image: $(basename "$tarball")"
        loaded="$(docker load -i "$tarball" | sed -n -e 's/^Loaded image: //p' -e 's/^Loaded image ID: //p' | head -n1)" \
          || { err "failed to load $(basename "$tarball")"; exit 1; }
        if [ -n "$expected" ] && ! docker image inspect "$expected" >/dev/null 2>&1; then
          if [ -n "$loaded" ] && [ "$loaded" != "$expected" ]; then
            warn "tar carries tag '${loaded}', retagging to '${expected}'."
            docker tag "$loaded" "$expected"
          fi
        fi
        count=$((count+1))
      done
    done
    if [ "$count" -lt 4 ]; then
      err "4 image tars were expected but only ${count} were loaded. Check the images/ directory."
      exit 1
    fi
  }
  load_images
fi

if ! offline_verify_docker_images; then
  err "image tag verification failed (see the list above)."
  exit 1
fi
info "all images present (app / postgres / redis / onlyoffice)."

use_interactive_passwords=0

# ---- 2. Generate .env (first run only) ----
if [ ! -f .env ]; then
  info "no .env found, generating one from .env.example..."
  ENV_BOOTSTRAP="$(mktemp "${RELEASE_DIR}/.env.bootstrap.XXXXXX")"
  cp .env.example "$ENV_BOOTSTRAP"
  trap 'rm -f "${ENV_BOOTSTRAP:-}"' EXIT INT TERM

  if command -v openssl >/dev/null 2>&1; then
    gen_hex(){ openssl rand -hex "$1"; }
    gen_alnum(){ openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  else
    # Fallback implementation when openssl is unavailable
    gen_hex(){ head -c "$(($1/2))" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
    gen_alnum(){ head -c "$1" /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  fi

  # Values may contain special characters; avoid sed escaping problems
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
        warn "the password needs at least ${min_len} characters, try again."
        continue
      fi
      printf 'Enter it again to confirm: ' >&2
      read -r -s b </dev/tty
      echo >&2
      if [ "$a" != "$b" ]; then
        warn "the two entries do not match, try again."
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
      warn "the password needs at least ${min_len} characters, generating one instead."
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
    info "set the install passwords (input is not echoed). JWT / OnlyOffice secrets are still generated automatically."
    warn "current admin email (ADMIN_EMAILS): ${ADMIN_EMAIL_PREVIEW}"
    warn "to change it: press Ctrl+C to exit, edit .env.example, or prepare a custom .env before running install.sh."
    printf 'Press Enter to continue setting passwords... ' >&2
    read -r _ </dev/tty
    echo
    ADMIN_PASSWORD_VAL="$(prompt_password_twice "Admin login password (ADMIN_PASSWORD, at least ${MIN_ADMIN_PASSWORD_LEN} characters): " "$MIN_ADMIN_PASSWORD_LEN")"
    if POSTGRES_PASSWORD_VAL="$(prompt_password_optional "Database password POSTGRES_PASSWORD (at least ${MIN_POSTGRES_PASSWORD_LEN} characters, press Enter to auto-generate): " "$MIN_POSTGRES_PASSWORD_LEN")"; then
      :
    else
      POSTGRES_PASSWORD_VAL="$(gen_hex 16)"
      info "generated a database password automatically (see POSTGRES_PASSWORD in .env)."
    fi
  else
    if [ "${INSTALL_NONINTERACTIVE:-}" = "1" ] || [ "${INSTALL_AUTO_PASSWORDS:-}" = "1" ]; then
      info "non-interactive mode: every secret is randomly generated (INSTALL_NONINTERACTIVE or INSTALL_AUTO_PASSWORDS)."
    else
      warn "this is not an interactive terminal, so passwords could not be prompted; random ones were generated (see .env)."
      warn "to set your own: run ./install.sh in an interactive terminal, or edit .env before installing."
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
    info "set DOMAIN_NAME / ONLYOFFICE_URL from this host's LAN IP (${HOST_IP})."
  else
    warn "could not detect a LAN IP, keeping localhost from .env.example; change it to the real IP for LAN access."
  fi

  if [ "$use_interactive_passwords" -eq 1 ]; then
    info "the admin password was written to .env (ADMIN_PASSWORD), store it safely."
  else
    warn "review and store ADMIN_PASSWORD / POSTGRES_PASSWORD from .env as soon as possible."
  fi

  mv "$ENV_BOOTSTRAP" .env
  rm -f "$ENV_BOOTSTRAP"
  trap - EXIT INT TERM
else
  info "existing .env detected, skipping generation."
fi

# ---- 3. Start ----
info "starting services (air-gapped mode, no remote image pulls)..."
$COMPOSE up -d --pull never

# ---- 4. Health check ----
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

info "waiting for the service to be ready (port $PORT_VAL, up to 150 seconds)..."
READY=0
for _ in $(seq 1 30); do
  if check_ready; then READY=1; break; fi
  sleep 5
done

OO_READY=0
if [ "$READY" -eq 1 ]; then
  info "waiting for OnlyOffice Document Server (port $OO_PORT_VAL, up to 300 seconds)..."
  for _ in $(seq 1 60); do
    if check_onlyoffice_ready; then OO_READY=1; break; fi
    sleep 5
  done
fi

ADMIN_EMAIL="$(grep -E '^ADMIN_EMAILS=' .env 2>/dev/null | head -1 | cut -d= -f2)"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"

echo
if [ "$READY" -eq 1 ]; then
  info "Done: Sally Enterprise deployed successfully!"
  DOMAIN_PREVIEW="$(grep -E '^DOMAIN_NAME=' .env 2>/dev/null | head -1 | cut -d= -f2-)"
  OO_URL_PREVIEW="$(grep -E '^ONLYOFFICE_URL=' .env 2>/dev/null | head -1 | cut -d= -f2-)"
  echo -e "   URL: ${C_GREEN}${DOMAIN_PREVIEW:-http://<this-host-LAN-IP>:${PORT_VAL}}${C_NC}"
  echo -e "   Admin console: ${C_GREEN}${DOMAIN_PREVIEW:-http://<this-host-LAN-IP>:${PORT_VAL}}/admin${C_NC}"
  echo -e "   OnlyOffice: ${C_GREEN}${OO_URL_PREVIEW:-http://<this-host-LAN-IP>:${OO_PORT_VAL}}${C_NC}/welcome/"
  if [ "$OO_READY" -eq 1 ]; then
    echo -e "   OnlyOffice healthcheck: ${C_GREEN}passed${C_NC}"
  else
    warn "OnlyOffice has not passed its healthcheck yet, so the editor may stay blank for now; you can run: curl -fsS http://127.0.0.1:${OO_PORT_VAL}/healthcheck"
  fi
  echo -e "   Admin email: ${C_GREEN}${ADMIN_EMAIL}${C_NC}"
  if [ -f .env ] && grep -q '^ADMIN_PASSWORD=' .env 2>/dev/null; then
    if [ "$use_interactive_passwords" -eq 1 ]; then
      echo -e "   Admin password: ${C_GREEN}the password you set during install${C_NC} (also visible as ADMIN_PASSWORD in .env)"
    else
      echo -e "   Admin password: see ${C_GREEN}ADMIN_PASSWORD${C_NC} in .env"
    fi
  fi
  echo -e "   Note: to allow open registration, keep ENABLE_REGIST=true in .env"
  echo -e "   Note: OnlyOffice defaults to the open source Community Edition; the Developer Edition needs license.lic, see release/README.md"
else
  err "the service did not become ready in time. Check the logs to locate the problem:"
  err "   ${COMPOSE} logs app"
  err "   ${COMPOSE} logs db"
  exit 1
fi
