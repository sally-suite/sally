# ============================================================
# Office Web Add-in install script - Windows
# Downloads the manifest and registers it into Office trusted
# directories.
#
# One-liner (requires an elevated PowerShell):
#   irm '<script url>' | iex
# ============================================================

param(
    [string]$ManifestUrl  = "__MANIFEST_URL__",
    [string]$HttpsBase    = "__HTTPS_BASE__",
    [string]$AddinName    = "__ADDIN_NAME__"
)

$ErrorActionPreference = "Stop"
$ProgressPreference    = "SilentlyContinue"   # Speeds up Invoke-WebRequest

function Write-Status($msg) { Write-Host "[*] $msg" -ForegroundColor Cyan }
function Write-OK($msg)     { Write-Host "[OK] $msg" -ForegroundColor Green }
function Write-Warn($msg)   { Write-Host "[!]  $msg" -ForegroundColor Yellow }
function Write-Fail($msg)   { Write-Host "[FAILED] $msg" -ForegroundColor Red; exit 1 }

# ── Privilege check ───────────────────────────────────────────────────────────
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    Write-Fail "Please run PowerShell as Administrator and try again`n  Right-click PowerShell → Run as Administrator"
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Magenta
Write-Host "  Office Web Add-in Installer (Windows)" -ForegroundColor Magenta
Write-Host "  Add-in name : $AddinName" -ForegroundColor Magenta
Write-Host "==================================================" -ForegroundColor Magenta
Write-Host ""

# ── Constants ─────────────────────────────────────────────────────────────────
$SHARE_NAME    = "OfficeAddins"
$CATALOG_DIR   = "C:\OfficeAddins"
$COMPUTER_NAME = [System.Net.Dns]::GetHostName()
$UNC_PATH      = "\\$COMPUTER_NAME\$SHARE_NAME"

# ── Work directory ────────────────────────────────────────────────────────────
$workDir      = "$env:TEMP\OfficeAddinInstall_$AddinName"
$manifestPath = "$workDir\manifest.xml"
New-Item -ItemType Directory -Force -Path $workDir | Out-Null

# ── Step 1: download manifest ─────────────────────────────────────────────────
Write-Status "Step 1/3  Downloading manifest..."
Write-Status "  Source: $ManifestUrl"
try {
    Invoke-WebRequest -Uri $ManifestUrl -OutFile $manifestPath -UseBasicParsing
    Write-OK "Manifest downloaded → $manifestPath"
} catch {
    Write-Fail "Failed to download the manifest: $_`n  Make sure the server is running: $ManifestUrl"
}

# Parse the add-in ID
try {
    [xml]$xml  = Get-Content $manifestPath -Encoding UTF8
    $addinId   = $xml.OfficeApp.Id
    Write-OK "  Add-in ID: $addinId"
} catch {
    Write-Warn "Could not parse the add-in ID from the manifest, continuing..."
    $addinId = [System.Guid]::NewGuid().ToString()
}

# ── Step 2: register manifest into Office trusted directories ─────────────────
Write-Status "Step 2/3  Registering the add-in into Office trusted directories..."

# Detect the installed Office version
$officeVersion = $null
foreach ($regRoot in @("HKCU:\Software\Microsoft\Office", "HKLM:\Software\Microsoft\Office")) {
    if (Test-Path $regRoot) {
        $ver = Get-ChildItem $regRoot |
            Where-Object { $_.PSChildName -match '^\d+\.\d+$' } |
            Sort-Object { [double]$_.PSChildName } -Descending |
            Select-Object -First 1
        if ($ver) { $officeVersion = $ver.PSChildName; break }
    }
}
if (-not $officeVersion) {
    Write-Fail "No Microsoft Office installation detected. Please make sure Office is installed."
}
Write-Status "  Detected Office version: $officeVersion"

# Create the directory and copy the manifest
New-Item -ItemType Directory -Force -Path $CATALOG_DIR | Out-Null
Copy-Item $manifestPath "$CATALOG_DIR\$AddinName.xml" -Force
Write-OK "  Manifest copied → $CATALOG_DIR\$AddinName.xml"

# Create the file share (allows anonymous read access)
Write-Status "  Creating file share $SHARE_NAME → $CATALOG_DIR ..."
try {
    # Delete the old share (ignore errors if it does not exist)
    cmd /c "net share $SHARE_NAME /delete /y" 2>&1 | Out-Null
    # Create the new share
    $shareResult = cmd /c "net share $SHARE_NAME=$CATALOG_DIR /grant:everyone,read" 2>&1
    Write-OK "  File share created: $UNC_PATH"
} catch {
    Write-Warn "Failed to create the file share (insufficient permissions?), falling back to a local path: $_"
}

# ── Step 3: register TrustedCatalogs (registry) ───────────────────────────────
Write-Status "Step 3/3  Registering TrustedCatalogs (registry)..."

$regPath = "HKCU:\Software\Microsoft\Office\$officeVersion\WEF\TrustedCatalogs"
if (-not (Test-Path $regPath)) {
    New-Item -Path $regPath -Force | Out-Null
}

# Check whether the same path (UNC or local) is already registered
$alreadyRegistered = Get-ChildItem $regPath -ErrorAction SilentlyContinue |
    Where-Object {
        $url = (Get-ItemProperty -Path $_.PSPath -Name "Url" -ErrorAction SilentlyContinue).Url
        $url -eq $UNC_PATH -or $url -eq $CATALOG_DIR
    }

if ($alreadyRegistered) {
    Write-Warn "Trusted catalog already registered, skipping (URL: $UNC_PATH)"
    # Ensure Flags=3 (show in menu)
    Set-ItemProperty -Path $alreadyRegistered.PSPath -Name "Flags" -Value 3
} else {
    $newGuid = [System.Guid]::NewGuid().ToString()
    $newKey  = "$regPath\{$newGuid}"
    New-Item -Path $newKey -Force | Out-Null
    Set-ItemProperty -Path $newKey -Name "Id"    -Value "{$newGuid}"
    Set-ItemProperty -Path $newKey -Name "Url"   -Value $UNC_PATH
    Set-ItemProperty -Path $newKey -Name "Flags" -Value 3
    Write-OK "  Trusted catalog registered (registry written)"
    Write-OK "  URL: $UNC_PATH"
    Write-OK "  Flags: 3 (show in menu)"
}

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  Installation complete! Next steps:" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  1. Restart the Office apps (Word / Excel / PowerPoint)"
Write-Host "  2. Insert → Get Add-ins → My Add-ins"
Write-Host "  3. Select the SHARED FOLDER tab at the top"
Write-Host "  4. Find \"$AddinName\" → click Add"
Write-Host ""
Write-Host "  Manifest  : $CATALOG_DIR\$AddinName.xml"
Write-Host "  Share path: $UNC_PATH"
Write-Host "  HTTPS URL : $HttpsBase"
Write-Host "==================================================" -ForegroundColor Green

# Open the directory for confirmation
Start-Process explorer.exe $CATALOG_DIR
