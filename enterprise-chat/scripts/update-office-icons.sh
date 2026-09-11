#!/bin/bash
# 将 enterprise-chat/icons/<图标集> 下的图标批量复制到各产品的 assets 目录
#
# 用法:
#   ./scripts/update-office-icons.sh office-goht   # 替换为 office-goht 图标集
#   ./scripts/update-office-icons.sh               # 不替换（直接退出）
#
# 参数:
#   $1  图标集名称，为 enterprise-chat/icons/ 下的子文件夹名；为空则跳过
set -euo pipefail

ICON_SET="${1:-}"

if [ -z "$ICON_SET" ]; then
  echo "[INFO] 未指定图标集，跳过图标替换"
  exit 0
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$DIR/icons/$ICON_SET"
TARGETS=(
  "$DIR/server/public/office-chat/assets"
  "$DIR/server/public/only-chat/assets"
  "$DIR/server/public/outlook-chat/assets"
  "$DIR/server/public/wps-doc/assets"
  "$DIR/server/public/wps-sheet/assets"
  "$DIR/server/public/wps-slide/assets"
)

if [ ! -d "$SRC_DIR" ]; then
  echo "[ERROR] 源目录不存在: $SRC_DIR" >&2
  exit 1
fi

shopt -s nullglob
files=("$SRC_DIR"/*.png)
if [ ${#files[@]} -eq 0 ]; then
  echo "[ERROR] 源目录中没有找到 png 图标: $SRC_DIR" >&2
  exit 1
fi

for target in "${TARGETS[@]}"; do
  if [ ! -d "$target" ]; then
    echo "[ERROR] 目标目录不存在: $target" >&2
    exit 1
  fi
  cp -v "${files[@]}" "$target"/ | sed "s|^|  |"
  echo "[INFO] 已更新 $target: ${#files[@]} 个图标"
done

echo "[INFO] icon replace done, icon set: $ICON_SET"