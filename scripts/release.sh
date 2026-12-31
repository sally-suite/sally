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
#     3. Build the enterprise offline container bundle, named sally-enterprise-linux-amd64.tar.gz (version-free)
#     4. Build the desktop Mac package (pack:mac -> Sally-macOS-universal.zip, version-free)
#     5. Commit the version bumps, push the current branch and tag to the sally remote
#     6. Create a GitHub Release on sally-suite/sally and upload the Mac package + enterprise offline bundle.
#        Uploaded asset names are version-free (e.g. Sally-macOS-universal.zip) so the website can link
#        them once via https://github.com/$RELEASE_REPO/releases/latest/download/<asset> and never update again.
#     7. Pack the desktop web bundles (desk-chat/server/public/*). When WIN_HOST is set,
#        scp the archive to the Windows build machine and trigger `npm run release:win -- -SkipFrontend`
#        over ssh (bundles are never committed to git). Otherwise print manual follow-up commands.
#
#  Windows auto-build usage (run on the Mac build machine):
#     WIN_HOST=user@192.168.1.50 npm run release -- 1.37.6
#     WIN_HOST=user@192.168.1.50 WIN_REPO=D:/work/mate-chat npm run release -- 1.37.6   # custom repo path
#
#  One-time Windows prerequisites:
#     - OpenSSH Server enabled + ssh key auth from the Mac (admin users: public key must go
#       into C:\ProgramData\ssh\administrators_authorized_keys)
#     - Repo cloned at WIN_REPO (default D:/work/mate-chat) and gh auth login done
#
#  The Windows package cannot be built on Mac (NSIS + signing certificate); the Windows
#  machine runs npm run release:win to pull the code, unpack the bundles, build the
#  installer and upload it to the same Release.
# ============================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-}"
VERSION="${VERSION#v}"
TAG="v${VERSION}"
RELEASE_REPO="sally-suite/sally"
RELEASE_REMOTE="origin"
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
# build.sh now produces a version-free name: sally-enterprise-linux-amd64.tar.gz
ENTERPRISE_SRC="enterprise-chat/sally-enterprise-linux-amd64.tar.gz"
ENTERPRISE_ASSET="sally-enterprise-linux-amd64.tar.gz"
[ -f "$ENTERPRISE_SRC" ] || { err "container bundle was not produced: $ENTERPRISE_SRC"; exit 1; }
mv "$ENTERPRISE_SRC" "$RELEASE_OUT/$ENTERPRISE_ASSET"
info "enterprise offline bundle: release-out/$ENTERPRISE_ASSET"

# ---- 4. Mac desktop package ----
step "build Mac desktop package (pack:mac)"
(
  cd desk-chat
  npm run pack:mac
)
# pack.js now produces a version-free name: Sally-macOS-universal.zip
MAC_ZIP="desk-chat/pack/mac/Sally-macOS-universal.zip"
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

- macOS (universal): Sally-macOS-universal.zip
- Windows (x64): Sally-windows-x64.zip (uploaded by the Windows build machine)
- Enterprise offline deployment bundle (linux/amd64): ${ENTERPRISE_ASSET}"

gh release create "$TAG" \
  --repo "$RELEASE_REPO" \
  --title "Sally $TAG" \
  --notes "$NOTES" \
  "$MAC_ZIP" \
  "$RELEASE_OUT/$ENTERPRISE_ASSET"

# ---- 7. Windows build: auto over ssh when WIN_HOST is set, manual hint otherwise ----
WIN_HOST="${WIN_HOST:-}"
WIN_REPO="${WIN_REPO:-D:/work/mate-chat}"
# Outlook-chat desktop integration was retired; admin is the enterprise management page
# built by desk-chat/web-admin and must ship to Windows.
BUNDLES=(only-chat office-chat wps-doc wps-sheet wps-slide sally-chat admin)
BUNDLES_TGZ="$RELEASE_OUT/desk-web-bundles-$TAG.tgz"

echo ""
info "release published: https://github.com/$RELEASE_REPO/releases/tag/$TAG"
info "website download links (permanent, track the latest release):"
echo "    https://github.com/$RELEASE_REPO/releases/latest/download/Sally-macOS-universal.zip"
echo "    https://github.com/$RELEASE_REPO/releases/latest/download/Sally-windows-x64.zip"
echo "    https://github.com/$RELEASE_REPO/releases/latest/download/$ENTERPRISE_ASSET"

if [ -n "$WIN_HOST" ]; then
  step "pack desktop web bundles -> $BUNDLES_TGZ"
  ( cd desk-chat/server/public && tar -czf "$BUNDLES_TGZ" "${BUNDLES[@]}" )
  [ -f "$BUNDLES_TGZ" ] || { err "bundles archive was not produced: $BUNDLES_TGZ"; exit 1; }
  info "bundles archive: $(du -h "$BUNDLES_TGZ" | cut -f1)"

  step "upload bundles to $WIN_HOST (home dir)"
  scp -q "$BUNDLES_TGZ" "$WIN_HOST:desk-web-bundles.tgz"

  # Build the quoted PowerShell directory list for the pre-extract cleanup
  WIN_DIRS="$(printf "'desk-chat\\\\server\\\\public\\\\%s'," "${BUNDLES[@]}")"
  WIN_DIRS="${WIN_DIRS%,}"

  WIN_SCRIPT="\
if (-not (Test-Path '$WIN_REPO/.git')) { throw \"repo not found: $WIN_REPO — clone it first\" }
Set-Location '$WIN_REPO'
git pull --ff-only
if (\$LASTEXITCODE -ne 0) { throw 'git pull failed' }
New-Item -ItemType Directory -Force -Path 'desk-chat\server\public' | Out-Null
Remove-Item -Recurse -Force $WIN_DIRS -ErrorAction SilentlyContinue
tar -xzf \"\$HOME\desk-web-bundles.tgz\" -C 'desk-chat\server\public'
if (\$LASTEXITCODE -ne 0) { throw 'bundle extract failed' }
npm run release:win -- -SkipFrontend
if (\$LASTEXITCODE -ne 0) { throw 'release:win failed' }
"

  step "trigger release:win on $WIN_HOST ($WIN_REPO, -SkipFrontend)"
  printf '%s\n' "$WIN_SCRIPT" | ssh "$WIN_HOST" "powershell -NoProfile -ExecutionPolicy Bypass -Command -"

  info "Windows package uploaded to the same Release: https://github.com/$RELEASE_REPO/releases/tag/$TAG"
else
  echo -e "${C_BLUE}----------------------------------------------------------------${C_NC}"
  echo -e "${C_GREEN}[NEXT]${C_NC} Set WIN_HOST to automate the Windows build, e.g."
  echo ""
  echo "    WIN_HOST=user@windows-host npm run release -- $VERSION"
  echo ""
  echo -e "Or run in the repo root on the Windows build machine:"
  echo ""
  echo "    git pull"
  echo "    npm run release:win                    # builds frontends on Windows (slow)"
  echo "    npm run release:win -- -SkipFrontend   # reuses bundles copied over manually"
  echo ""
  echo -e "The script builds the Windows installer and uploads Sally-${VERSION}-windows-x64.zip to the same Release."
  echo -e "${C_BLUE}----------------------------------------------------------------${C_NC}"
fi
