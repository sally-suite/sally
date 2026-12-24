#!/usr/bin/env bash
# ============================================================
# Office Web Add-in install script - macOS
# Downloads the manifest and registers it into Office trusted
# directories.
#
# One-liner (requires sudo):
#   curl -fsSL '<script url>' | sudo bash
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
fail()   { echo -e "${RED}[FAILED] $*${NC}"; exit 1; }

# ── Privilege check ───────────────────────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
    fail "Please run this script with sudo:\n  sudo bash $0"
fi

# ── Resolve the real user's HOME (under sudo $HOME points to /var/root) ───────
REAL_HOME="$HOME"
if [ -n "${SUDO_USER:-}" ]; then
    REAL_HOME=$(eval echo "~${SUDO_USER}")
fi

echo ""
echo -e "${MAGENTA}=================================================="
echo   "  Office Web Add-in Installer (macOS)"
echo   "  Add-in name : $ADDIN_NAME"
echo -e "==================================================${NC}"
echo ""

# ── Work directory ────────────────────────────────────────────────────────────
WORK_DIR=$(mktemp -d /tmp/OfficeAddinInstall_XXXXXX)
MANIFEST_PATH="$WORK_DIR/manifest.xml"
cleanup() { rm -rf "$WORK_DIR"; }
trap cleanup EXIT

# ── Step 1: download manifest ─────────────────────────────────────────────────
status "Step 1/2  Downloading manifest..."
status "  Source: $MANIFEST_URL"
curl -fsSL "$MANIFEST_URL" -o "$MANIFEST_PATH" \
    || fail "Failed to download the manifest. Make sure the server is running: $MANIFEST_URL"
ok "Manifest downloaded → $MANIFEST_PATH"

# Parse the add-in ID
ADDIN_ID=$(xmllint --xpath "string(//*[local-name()='Id'])" "$MANIFEST_PATH" 2>/dev/null || echo "unknown")
ok "  Add-in ID: $ADDIN_ID"

# ── Step 2: register manifest into Office trusted directories ─────────────────
status "Step 2/2  Registering the add-in into Office trusted directories..."

INSTALLED_COUNT=0

# wef directories of the macOS Office apps
declare -a APP_DIRS=(
    "$REAL_HOME/Library/Containers/com.microsoft.Word/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Excel/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef"
    "$REAL_HOME/Library/Containers/com.microsoft.Outlook/Data/Documents/wef"
)

# Legacy path for Office 2016
LEGACY_DIR="$REAL_HOME/Library/Group Containers/UBF8T346G9.Office/User Content/Web Add-Ins"
if [ -d "$REAL_HOME/Library/Group Containers/UBF8T346G9.Office" ]; then
    APP_DIRS+=("$LEGACY_DIR")
fi

for DIR in "${APP_DIRS[@]}"; do
    PARENT="$(dirname "$DIR")"
    if [ -d "$PARENT" ]; then
        mkdir -p "$DIR"
        cp "$MANIFEST_PATH" "$DIR/${ADDIN_NAME}.xml"
        ok "  Copied → $DIR"
        INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
    fi
done

if [ "$INSTALLED_COUNT" -eq 0 ]; then
    fail "No Microsoft Office installation directory detected. Please make sure Office is installed."
fi

ok "Installed into $INSTALLED_COUNT Office app directories"

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}=================================================="
echo   "  Installation complete! Next steps:"
echo   "=================================================="
echo   "  1. Restart the Office apps (Word / Excel / PowerPoint)"
echo   "  2. Insert → My Add-ins → Developer Add-ins"
echo   "  3. Find \"$ADDIN_NAME\" → click Add"
echo   ""
echo   "  HTTPS URL: $HTTPS_BASE"
echo -e "==================================================${NC}"
