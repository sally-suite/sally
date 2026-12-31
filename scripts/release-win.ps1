# ============================================================
#  Sally Windows release script (run in the repo root on the Windows build machine)
#
#  Prerequisites:
#     - Git, Node.js and the gh CLI installed (gh auth login done)
#     - Repo synced: the Mac side release.sh has pushed the release branch and tag
#
#  Usage:
#     git pull
#     npm run release:win               # version read from desk-chat/package.json
#     npm run release:win -- 1.37.7     # explicit version (must match the Mac-side release)
#     npm run release:win -- -SkipFrontend   # skip frontend builds (only rebuild the server),
#                                       # reuse the existing server/public bundles as-is
#
#  PowerShell 5.1 note: the -SkipFrontend switch is the way to skip frontend builds;
#  environment variables like "SKIP_FRONTEND=1 npm run ..." do not work on Windows.
#
#  Flow:
#     1. Read the version from desk-chat/package.json (written by the Mac side release)
#     2. Build frontend bundles (build:web) — bundles under server/public are not
#        committed to git, so they must be built on this machine
#     3. npm run pack:win builds and packs Sally-<version>-windows-x64.zip
#     4. Upload it to the same GitHub Release (sally-suite/sally)
# ============================================================
param(
  [string]$Version,
  [switch]$SkipFrontend
)

$ErrorActionPreference = "Stop"

$ReleaseRepo = "sally-suite/sally"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step($msg) { Write-Host "[STEP] $msg" -ForegroundColor Blue }
function Info($msg) { Write-Host "[INFO] $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "[WARN] $msg" -ForegroundColor Yellow }
function Err($msg)  { Write-Host "[ERROR] $msg" -ForegroundColor Red; exit 1 }

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Err "gh CLI is not installed, install it and run gh auth login: https://cli.github.com/"
}

# 1. Resolve the version: explicit argument takes precedence, otherwise read desk-chat/package.json
if (-not $Version) {
  $Version = (Get-Content "$Root/desk-chat/package.json" -Raw | ConvertFrom-Json).version
  $VersionSource = "desk-chat/package.json"
} else {
  $VersionSource = "argument"
}
$tag = "v$Version"
Info "version: $tag (from $VersionSource)"

# 2. Make sure the target Release exists (created by the Mac side)
gh release view $tag --repo $ReleaseRepo | Out-Null
if ($LASTEXITCODE -ne 0) {
  Err "GitHub Release $tag does not exist, run npm run release -- $Version on the Mac side first"
}

# 3. Build frontend bundles (frontend bundles under server/public are not committed to git).
#    Skip with -SkipFrontend when server/public is already up to date.
if ($SkipFrontend) {
  Warn "-SkipFrontend given, skipping frontend builds (server/public is reused as-is)"
} else {
  Step "build frontend bundles (build:web)"
  Push-Location "$Root/desk-chat"
  try {
    npm run build:web
    if ($LASTEXITCODE -ne 0) { throw "build:web failed" }
  } finally {
    Pop-Location
  }
}

# 4. Build the Windows package
Step "build Windows package (pack:win)"
Push-Location "$Root/desk-chat"
try {
  npm run pack:win
  if ($LASTEXITCODE -ne 0) { throw "pack:win failed" }
} finally {
  Pop-Location
}

# 5. Upload to the Release. pack.js now produces a version-free name: Sally-windows-x64.zip
$zip = "desk-chat/pack/windows/Sally-windows-x64.zip"
if (-not (Test-Path "$Root/$zip")) {
  Err "Windows package was not produced: $zip"
}

Step "upload $zip -> Release $tag"
gh release upload $tag $zip --repo $ReleaseRepo --clobber
if ($LASTEXITCODE -ne 0) { Err "upload failed" }

Info "release published: https://github.com/$ReleaseRepo/releases/tag/$tag"
Info "website download link (permanent, tracks the latest release):"
Info "    https://github.com/$ReleaseRepo/releases/latest/download/Sally-windows-x64.zip"
