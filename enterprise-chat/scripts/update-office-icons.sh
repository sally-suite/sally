#!/bin/bash
# Bulk-copy icons from enterprise-chat/icons/<icon set> into each product's assets directory
#
# Usage:
#   ./scripts/update-office-icons.sh office-goht   # swap to the office-goht icon set
#   ./scripts/update-office-icons.sh               # no swap (exits immediately)
#
# Arguments:
#   $1  icon set name, a subfolder under enterprise-chat/icons/; empty means skip
set -euo pipefail

ICON_SET="${1:-}"

if [ -z "$ICON_SET" ]; then
  echo "[INFO] no icon set specified, skipping icon swap"
  exit 0
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$DIR/icons/$ICON_SET"
TARGETS=(
  "$DIR/server/public/office-chat/assets"
  "$DIR/server/public/outlook-chat/assets"
  "$DIR/server/public/wps-doc/assets"
  "$DIR/server/public/wps-sheet/assets"
  "$DIR/server/public/wps-slide/assets"
)

if [ ! -d "$SRC_DIR" ]; then
  echo "[ERROR] source directory does not exist: $SRC_DIR" >&2
  exit 1
fi

shopt -s nullglob
files=("$SRC_DIR"/*.png)
if [ ${#files[@]} -eq 0 ]; then
  echo "[ERROR] no png icons found in the source directory: $SRC_DIR" >&2
  exit 1
fi

for target in "${TARGETS[@]}"; do
  if [ ! -d "$target" ]; then
    echo "[ERROR] target directory does not exist: $target" >&2
    exit 1
  fi
  cp -v "${files[@]}" "$target"/ | sed "s|^|  |"
  echo "[INFO] updated $target: ${#files[@]} icons"
done

echo "[INFO] icon replace done, icon set: $ICON_SET"
