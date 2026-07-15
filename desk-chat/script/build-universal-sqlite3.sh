#!/bin/bash
# =============================================================================
# build-universal-sqlite3.sh
# 
# 将 sqlite3 的 node_sqlite3.node 编译为 Universal (arm64 + x64) 二进制，
# 使其同时支持 Apple Silicon 和 Intel Mac。
#
# 原理：
#   1. 当前 node_modules 中已有 arm64 的 node_sqlite3.node（在 Apple Silicon 上安装得到）
#   2. 从 GitHub Releases 下载 x64 的预编译二进制
#   3. 用 lipo -create 合并为 fat binary
#
# 使用方式：在 dist:mac 流程中，于 electron-builder 打包前调用
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SERVER_DIR="$PROJECT_DIR/server"

# sqlite3 版本（从 package.json 读取）
SQLITE3_VERSION=$(node -e "console.log(require('$SERVER_DIR/node_modules/sqlite3/package.json').version)")
echo "🔍 sqlite3 version: $SQLITE3_VERSION"

# N-API 版本检测
# 优先从当前 Node.js 运行时获取 N-API 版本号
# Electron 32 = Node.js 20 = napi-v9, 之后的版本可能更高
# 同时尝试列表，按优先级从高到低
NAPI_VERSION=$(node -e "console.log(process.versions.napi || '')" 2>/dev/null || echo "")
if [ -n "$NAPI_VERSION" ]; then
  echo "🔍 Detected N-API version from runtime: $NAPI_VERSION"
else
  echo "⚠️  Could not detect N-API version from runtime, will try common versions..."
fi

# 尝试加载 sqlite3 binding 验证 N-API 版本兼容性
# 按优先级尝试：当前检测版本 → v9 → v6 → v3
DETECTED_LOADED=false
for try_napi in "$NAPI_VERSION" "9" "6" "3"; do
  [ -z "$try_napi" ] && continue
  if node -e "
    process.versions.napi = '$try_napi';
    try {
      require('$SERVER_DIR/node_modules/sqlite3');
      process.exit(0);
    } catch(e) {
      process.exit(1);
    }
  " 2>/dev/null; then
    echo "✅ sqlite3 binding loads successfully with N-API v$try_napi"
    NAPI_VERSION="$try_napi"
    DETECTED_LOADED=true
    break
  else
    echo "   napi-v$try_napi not compatible, trying next..."
  fi
done

if [ "$DETECTED_LOADED" != "true" ]; then
  echo "⚠️  Could not verify sqlite3 loading with any N-API version."
  echo "   Will try napi-v$NAPI_VERSION (from runtime) as download target."
fi

# 构建目录
BUILD_DIR="$SERVER_DIR/node_modules/sqlite3/build"
RELEASE_DIR="$BUILD_DIR/Release"
X64_DIR="$BUILD_DIR/x64"

# 当前 arm64 的 .node 文件
ARM64_NODE="$RELEASE_DIR/node_sqlite3.node"

# 检查 arm64 文件是否存在
if [ ! -f "$ARM64_NODE" ]; then
  echo "❌ arm64 node_sqlite3.node not found at: $ARM64_NODE"
  echo "   Please run 'npm run install:server' first."
  exit 1
fi

# 检查当前文件确实是 arm64
CURRENT_ARCH=$(file "$ARM64_NODE" | grep -o "arm64\|x86_64" || echo "unknown")
echo "📦 Current architecture: $CURRENT_ARCH"

if [ "$CURRENT_ARCH" = "x86_64" ]; then
  echo "⚠️  Current binary is already x86_64, nothing to do."
  exit 0
fi

# 如果已经是 universal，跳过（但仍需清理可能残留的备份文件）
if file "$ARM64_NODE" | grep -q "universal\|fat"; then
  echo "✅ node_sqlite3.node is already universal, skipping."
  # 清理可能残留的备份文件
  if [ -f "$ARM64_NODE.arm64.backup" ]; then
    echo "🧹 Removing leftover backup file..."
    rm -f "$ARM64_NODE.arm64.backup"
  fi
  exit 0
fi

# 创建临时目录
TEMP_DIR=$(mktemp -d)
trap "rm -rf $TEMP_DIR" EXIT

# 下载 x64 的预编译二进制
X64_TAR_NAME="sqlite3-v${SQLITE3_VERSION}-napi-v${NAPI_VERSION}-darwin-x64.tar.gz"
X64_URL="https://github.com/TryGhost/node-sqlite3/releases/download/v${SQLITE3_VERSION}/${X64_TAR_NAME}"

echo ""
echo "📥 Downloading x64 prebuilt binary..."
echo "   URL: $X64_URL"

if command -v curl &>/dev/null; then
  curl -sL -o "$TEMP_DIR/$X64_TAR_NAME" "$X64_URL"
elif command -v wget &>/dev/null; then
  wget -q -O "$TEMP_DIR/$X64_TAR_NAME" "$X64_URL"
else
  echo "❌ Neither curl nor wget found. Please install one of them."
  exit 1
fi

# 解压
echo "📦 Extracting..."
tar -xzf "$TEMP_DIR/$X64_TAR_NAME" -C "$TEMP_DIR"

# 找到解压后的 .node 文件
X64_NODE=$(find "$TEMP_DIR" -name "node_sqlite3.node" -type f 2>/dev/null | head -1)

if [ -z "$X64_NODE" ]; then
  echo "❌ Could not find node_sqlite3.node in the downloaded archive."
  echo "   Contents of temp dir:"
  ls -laR "$TEMP_DIR"
  exit 1
fi

# 验证 x64 文件
X64_ARCH=$(file "$X64_NODE" | grep -o "x86_64" || echo "unknown")
if [ "$X64_ARCH" != "x86_64" ]; then
  echo "❌ Downloaded binary is not x86_64. Got: $X64_ARCH"
  file "$X64_NODE"
  exit 1
fi
echo "✅ x64 binary verified: $(file "$X64_NODE" | grep -o 'Mach-O.*')"

# 备份原始 arm64 文件
echo ""
echo "💾 Backing up original arm64 binary..."
cp "$ARM64_NODE" "$ARM64_NODE.arm64.backup"
echo "   Backup: $ARM64_NODE.arm64.backup"

# 用 lipo 创建 universal binary
echo ""
echo "🔗 Creating universal binary with lipo..."
lipo -create -output "$TEMP_DIR/node_sqlite3.universal.node" \
  "$ARM64_NODE" \
  "$X64_NODE"

# 替换原文件
cp "$TEMP_DIR/node_sqlite3.universal.node" "$ARM64_NODE"

# 验证结果
echo ""
echo "✅ Universal binary created successfully!"
echo "   File: $ARM64_NODE"
file "$ARM64_NODE"

# 显示架构信息
echo ""
echo "📋 Architectures included:"
lipo -info "$ARM64_NODE"

# 清理 sqlite3 的 node_modules/.bin 中的死链接
# electron-builder 在构建 universal 包时会 stat 这些文件，
# 死链接会导致 ENOENT 错误
echo ""
echo "🧹 Cleaning up dead symlinks in sqlite3's .bin..."
SQLITE3_BIN_DIR="$SERVER_DIR/node_modules/sqlite3/node_modules/.bin"
if [ -d "$SQLITE3_BIN_DIR" ]; then
  for link in "$SQLITE3_BIN_DIR"/*; do
    if [ -L "$link" ] && [ ! -e "$link" ]; then
      echo "   Removing dead symlink: $link"
      rm -f "$link"
    fi
  done
  echo "✅ Dead symlinks cleaned."
else
  echo "   No .bin directory found, skipping."
fi

# 清理备份文件
# 必须删除，否则 electron-builder 构建 universal 包时会检测到这个 Mach-O 文件
# 在 x64 和 arm64 构建中相同，从而报错
if [ -f "$ARM64_NODE.arm64.backup" ]; then
  echo ""
  echo "🧹 Removing backup file (must not be included in universal build)..."
  rm -f "$ARM64_NODE.arm64.backup"
  echo "✅ Backup removed."
fi

echo ""
echo "🎉 Done! node_sqlite3.node is now universal."
