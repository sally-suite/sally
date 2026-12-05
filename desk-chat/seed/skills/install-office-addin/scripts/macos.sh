#!/usr/bin/env bash
# ============================================================
# Office Web Add-in 本地安装脚本 - macOS
# 功能：安装根证书 + 注册 manifest 到 Office 受信任目录
#
# 用法（需要 sudo）：
#   sudo bash install-addin-macos.sh
#   sudo bash install-addin-macos.sh "MyAddinName"
# ============================================================

set -euo pipefail

ADDIN_NAME="${1:-SallySuite}"
CERT_URL="${2:-http://localhost:5893/certificates/rootCA.crt}"
MANIFEST_URL="${3:-http://localhost:5893/api/manifest/office-addin.xml}"
HTTPS_BASE="${4:-https://localhost:5894}"
# 注意：端口号可通过环境变量 PORT（HTTP）/ HTTPS_PORT 配置，默认 5893/5894

GREEN='\033[0;32m'; CYAN='\033[0;36m'; RED='\033[0;31m'
YELLOW='\033[1;33m'; MAGENTA='\033[0;35m'; NC='\033[0m'
status() { echo -e "${CYAN}[*] $*${NC}"; }
ok()     { echo -e "${GREEN}[OK] $*${NC}"; }
warn()   { echo -e "${YELLOW}[!]  $*${NC}"; }
fail()   { echo -e "${RED}[失败] $*${NC}"; exit 1; }

# ── 权限检查 ──────────────────────────────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
    fail "请使用 sudo 运行此脚本:\n  sudo bash $0"
fi

echo ""
echo -e "${MAGENTA}=================================================="
echo   "  Office Web Add-in 安装程序 (macOS)"
echo   "  插件名称 : $ADDIN_NAME"
echo -e "==================================================${NC}"
echo ""

# ── 工作目录 ──────────────────────────────────────────────────────────────────
WORK_DIR=$(mktemp -d /tmp/OfficeAddinInstall_XXXXXX)
CERT_PATH="$WORK_DIR/root-cert.pem"
MANIFEST_PATH="$WORK_DIR/manifest.xml"

cleanup() { rm -rf "$WORK_DIR"; }
trap cleanup EXIT

# ── Step 1: 下载根证书 ────────────────────────────────────────────────────────
status "Step 1/4  下载根证书..."
status "  来源: $CERT_URL"

# -k 忽略 TLS 验证（证书尚未安装时下载自身）
curl -fsSL -k "$CERT_URL" -o "$CERT_PATH" \
    || fail "下载证书失败，请确认服务器已启动: $CERT_URL"

ok "证书已下载 → $CERT_PATH"

# ── Step 2: 安装证书到系统钥匙串 ─────────────────────────────────────────────
status "Step 2/4  安装证书到系统受信任根证书目录..."

# 获取证书指纹，检查是否已安装
THUMBPRINT=$(openssl x509 -in "$CERT_PATH" -noout -fingerprint -sha1 2>/dev/null \
    | sed 's/SHA1 Fingerprint=//' | tr -d ':' | tr '[:upper:]' '[:lower:]')

ALREADY=$(security find-certificate -a -Z /Library/Keychains/System.keychain 2>/dev/null \
    | grep -i "$THUMBPRINT" || true)

if [ -n "$ALREADY" ]; then
    warn "证书已存在，跳过安装（指纹: $THUMBPRINT）"
else
    security add-trusted-cert \
        -d \
        -r trustRoot \
        -k /Library/Keychains/System.keychain \
        "$CERT_PATH" \
        || fail "证书安装失败（请确认证书格式正确）"

    ok "证书已安装到系统钥匙串"
    openssl x509 -in "$CERT_PATH" -noout -subject -dates 2>/dev/null | \
        sed 's/^/    /' || true
fi

# ── Step 3: 下载 manifest ─────────────────────────────────────────────────────
status "Step 3/4  下载 manifest..."
status "  来源: $MANIFEST_URL"

curl -fsSL -k "$MANIFEST_URL" -o "$MANIFEST_PATH" \
    || fail "下载 manifest 失败，请确认服务器已启动: $MANIFEST_URL"

ok "Manifest 已下载 → $MANIFEST_PATH"

# 解析 Add-in ID
ADDIN_ID=$(xmllint --xpath "string(//*[local-name()='Id'])" "$MANIFEST_PATH" 2>/dev/null || echo "unknown")
ok "  Add-in ID: $ADDIN_ID"

# ── Step 4: 注册 manifest 到 Office 受信任目录 ────────────────────────────────
status "Step 4/4  注册插件到 Office 受信任目录..."

INSTALLED_COUNT=0

# macOS Office 各 app 的 wef 目录
declare -a APP_DIRS=(
    "$HOME/Library/Containers/com.microsoft.Word/Data/Documents/wef"
    "$HOME/Library/Containers/com.microsoft.Excel/Data/Documents/wef"
    "$HOME/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef"
    "$HOME/Library/Containers/com.microsoft.Outlook/Data/Documents/wef"
)

# 兼容 Office 2016 旧路径
LEGACY_DIR="$HOME/Library/Group Containers/UBF8T346G9.Office/User Content/Web Add-Ins"
if [ -d "$HOME/Library/Group Containers/UBF8T346G9.Office" ]; then
    APP_DIRS+=("$LEGACY_DIR")
fi

for DIR in "${APP_DIRS[@]}"; do
    PARENT="$(dirname "$DIR")"
    if [ -d "$PARENT" ]; then
        mkdir -p "$DIR"
        cp "$MANIFEST_PATH" "$DIR/${ADDIN_NAME}.xml"
        ok "  已复制 → $DIR"
        INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
    fi
done

if [ "$INSTALLED_COUNT" -eq 0 ]; then
    fail "未检测到 Microsoft Office 安装目录，请确认 Office 已正确安装"
fi

ok "共安装到 $INSTALLED_COUNT 个 Office 应用目录"

# ── 完成 ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}=================================================="
echo   "  安装完成！后续步骤："
echo   "=================================================="
echo   "  1. 重启 Office 应用（Word / Excel / PowerPoint）"
echo   "  2. 插入 → 我的加载项 → 开发人员加载项"
echo   "  3. 找到「$ADDIN_NAME」→ 点击【添加】"
echo   ""
echo   "  证书验证: 钥匙串访问 → 系统 → 证书"
echo   "  HTTPS 地址: $HTTPS_BASE"
echo -e "==================================================${NC}"

# 打开钥匙串供用户确认
open /System/Applications/Utilities/Keychain\ Access.app 2>/dev/null || true
