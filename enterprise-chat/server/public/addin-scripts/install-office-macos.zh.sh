#!/usr/bin/env bash
# ============================================================
# Office Web Add-in 安装脚本 - macOS
# 功能：下载并注册 manifest 到 Office 受信任目录
#
# 一键执行（需要 sudo）：
#   curl -fsSL '<脚本地址>' | sudo bash
# ============================================================

set -euo pipefail

ADDIN_NAME="${1:-__ADDIN_NAME__}"
MANIFEST_URL="${2:-__MANIFEST_URL__}"
HTTPS_BASE="${3:-__HTTPS_BASE__}"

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

# ── 解析真实用户的 HOME（sudo 下 $HOME 指向 /var/root，需还原）────────────────
REAL_HOME="$HOME"
if [ -n "${SUDO_USER:-}" ]; then
    REAL_HOME=$(eval echo "~${SUDO_USER}")
fi

echo ""
echo -e "${MAGENTA}=================================================="
echo   "  Office Web Add-in 安装程序 (macOS)"
echo   "  插件名称 : $ADDIN_NAME"
echo -e "==================================================${NC}"
echo ""

# ── 工作目录 ──────────────────────────────────────────────────────────────────
WORK_DIR=$(mktemp -d /tmp/OfficeAddinInstall_XXXXXX)
MANIFEST_PATH="$WORK_DIR/manifest.xml"
cleanup() { rm -rf "$WORK_DIR"; }
trap cleanup EXIT

# ── Step 1: 下载 manifest ─────────────────────────────────────────────────────
status "Step 1/2  下载 manifest..."
status "  来源: $MANIFEST_URL"
curl -fsSL "$MANIFEST_URL" -o "$MANIFEST_PATH" \
    || fail "下载 manifest 失败，请确认服务器已启动: $MANIFEST_URL"
ok "Manifest 已下载 → $MANIFEST_PATH"

# 解析 Add-in ID
ADDIN_ID=$(xmllint --xpath "string(//*[local-name()='Id'])" "$MANIFEST_PATH" 2>/dev/null || echo "unknown")
ok "  Add-in ID: $ADDIN_ID"

# ── Step 2: 注册 manifest 到 Office 受信任目录 ────────────────────────────────
status "Step 2/2  注册插件到 Office 受信任目录..."

INSTALLED_COUNT=0

# macOS Office 各 app 的 wef 目录
declare -a APP_DIRS=(
    "$REAL_HOME/Library/Containers/com.microsoft.Word/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Excel/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Outlook/Data/Documents/wef"
)

# 兼容 Office 2016 旧路径
LEGACY_DIR="$REAL_HOME/Library/Group Containers/UBF8T346G9.Office/User Content/Web Add-Ins"
if [ -d "$REAL_HOME/Library/Group Containers/UBF8T346G9.Office" ]; then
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
echo   "  HTTPS 地址: $HTTPS_BASE"
echo -e "==================================================${NC}"
