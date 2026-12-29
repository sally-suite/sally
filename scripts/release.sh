#!/usr/bin/env bash
# ============================================================
#  Sally one-click release orchestrator (run on the Mac build machine)
#
#  Usage:
#     npm run release -- 1.37.6        # release unified version 1.37.6
#     npm run release -- v1.37.6       # v prefix is accepted too
#     SKIP_FRONTEND=1 npm run release -- 1.37.6   # skip frontend builds (only rebuild the server),
#                                                 # reuse the existing server/public bundles as-is
#
#  Flow:
#     1. Write the unified version into desk-chat / enterprise-chat package.json
#     2. Build desktop frontends (build:desk) + enterprise frontends (build:enter)
#     3. Build the enterprise offline container bundle, rename to sally-enterprise-v<version>-linux-amd64.tar.gz
#     4. Build the desktop Mac package (pack:mac -> Sally-<version>-macOS-universal.zip)
#     5. Commit the version bumps, push the current branch and tag to the sally remote
#     6. Create a GitHub Release on sally-suite/sally and upload the Mac package + enterprise offline bundle
#     7. Print the commands to run on the Windows build machine
#
#  The Windows package cannot be built on Mac (NSIS + signing certificate); the Windows
#  machine runs npm run release:win to pull the code, build the installer and upload it
#  to the same Release.
# ============================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-}"
VERSION="${VERSION#v}"
TAG="v${VERSION}"
RELEASE_REPO="sally-suite/sally"
RELEASE_REMOTE="sally"
RELEASE_OUT="$ROOT/release-out"

C_GREEN='\033[0;32m'; C_YELLOW='\033[1;33m'; C_RED='\033[0;31m'; C_BLUE='\033[0;34m'; C_NC='\033[0m'
step(){ echo -e "${C_BLUE}[STEP]${C_NC} $*"; }
info(){ echo -e "${C_GREEN}[INFO]${C_NC} $*"; }
warn(){ echo -e "${C_YELLOW}[WARN]${C_NC} $*"; }
err(){  echo -e "${C_RED}[ERROR]${C_NC} $*" >&2; }

if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  err "usage: npm run release -- <version>   e.g. npm run release -- 1.37.6"
  exit 1
fi

# ---- 0. Preflight ----
step "preflight: version $TAG"

# Tolerate a previous interrupted run that already bumped the two package.json
# files: step 1 rewrites them deterministically, so they are safe to keep dirty.
DIRTY="$(git status --porcelain | grep -vE ' (desk-chat|enterprise-chat)/package\.json$' || true)"
if [ -n "$DIRTY" ]; then
  err "working tree has uncommitted changes, commit or stash them first (git status):"
  printf '%s\n' "$DIRTY" >&2
  exit 1
fi

if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  err "tag $TAG already exists; to re-release, delete it first: git tag -d $TAG && git push $RELEASE_REMOTE :refs/tags/$TAG"
  exit 1
fi

if gh release view "$TAG" --repo "$RELEASE_REPO" >/dev/null 2>&1; then
  err "GitHub Release $TAG already exists on $RELEASE_REPO"
  exit 1
fi

command -v gh >/dev/null || { err "gh CLI is not installed"; exit 1; }
gh auth status >/dev/null 2>&1 || { err "gh is not logged in, run gh auth login first"; exit 1; }

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
info "branch: $BRANCH   remote: $RELEASE_REMOTE ($RELEASE_REPO)"

mkdir -p "$RELEASE_OUT"

# ---- 1. Unified version bump ----
step "unified version bump -> $VERSION (desk-chat / enterprise-chat)"
node -e '
const fs = require("fs");
const version = process.argv[1];
for (const p of ["desk-chat/package.json", "enterprise-chat/package.json"]) {
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  j.version = version;
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
  console.log("  " + p + ": " + version);
}
' "$VERSION"

# ---- 2. Frontend builds ----
if [ "${SKIP_FRONTEND:-0}" != "1" ]; then
  step "build desktop frontends (build:desk)"
  npm run build:desk
  step "build enterprise frontends (build:enter)"
  npm run build:enter
else
  warn "SKIP_FRONTEND=1, skipping frontend builds"
fi

# ---- 3. Enterprise offline container bundle ----
step "build enterprise offline container bundle (linux/amd64)"
(
  cd enterprise-chat
  npm run build:amd64 -- "$VERSION"
)
ENTERPRISE_SRC="enterprise-chat/sally-enterprise-release-v${VERSION}.tar.gz"
ENTERPRISE_ASSET="sally-enterprise-v${VERSION}-linux-amd64.tar.gz"
[ -f "$ENTERPRISE_SRC" ] || { err "container bundle was not produced: $ENTERPRISE_SRC"; exit 1; }
mv "$ENTERPRISE_SRC" "$RELEASE_OUT/$ENTERPRISE_ASSET"
info "enterprise offline bundle: release-out/$ENTERPRISE_ASSET"

# ---- 4. Mac desktop package ----
step "build Mac desktop package (pack:mac)"
(
  cd desk-chat
  npm run pack:mac
)
MAC_ZIP="desk-chat/pack/mac/Sally-${VERSION}-macOS-universal.zip"
[ -f "$MAC_ZIP" ] || { err "Mac package was not produced: $MAC_ZIP"; exit 1; }
info "Mac package: $MAC_ZIP"

# ---- 5. Commit and push ----
step "commit version bumps, push $BRANCH -> $RELEASE_REMOTE"
git add -A
if git diff --cached --quiet; then
  warn "nothing to commit"
else
  git commit -m "Release $TAG"
fi
git push "$RELEASE_REMOTE" "$BRANCH"

git tag "$TAG"
git push "$RELEASE_REMOTE" "$TAG"

# ---- 6. Create the GitHub Release ----
step "create GitHub Release $TAG and upload assets"
NOTES="Sally ${TAG}

- macOS (universal): Sally-${VERSION}-macOS-universal.zip
- Windows (x64): Sally-${VERSION}-windows-x64.zip (uploaded by the Windows build machine)
- Enterprise offline deployment bundle (linux/amd64): ${ENTERPRISE_ASSET}"

gh release create "$TAG" \
  --repo "$RELEASE_REPO" \
  --title "Sally $TAG" \
  --notes "$NOTES" \
  "$MAC_ZIP" \
  "$RELEASE_OUT/$ENTERPRISE_ASSET"

# ---- 7. Windows follow-up hint ----
echo ""
info "release published: https://github.com/$RELEASE_REPO/releases/tag/$TAG"
echo -e "${C_BLUE}----------------------------------------------------------------${C_NC}"
echo -e "${C_GREEN}[NEXT]${C_NC} Run in the repo root on the Windows build machine:"
echo ""
echo "    git pull"
echo "    npm run release:win"
echo ""
echo -e "The script builds the Windows installer and uploads Sally-${VERSION}-windows-x64.zip to the same Release."
echo -e "${C_BLUE}----------------------------------------------------------------${C_NC}"
