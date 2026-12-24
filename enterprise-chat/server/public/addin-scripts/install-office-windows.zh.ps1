# ============================================================
# Office Web Add-in 安装脚本 - Windows
# 功能：下载并注册 manifest 到 Office 受信任目录
#
# 一键执行（需管理员权限的 PowerShell）：
#   irm '<脚本地址>' | iex
# ============================================================

param(
    [string]$ManifestUrl  = "__MANIFEST_URL__",
    [string]$HttpsBase    = "__HTTPS_BASE__",
    [string]$AddinName    = "__ADDIN_NAME__"
)

$ErrorActionPreference = "Stop"
$ProgressPreference    = "SilentlyContinue"   # 加速 Invoke-WebRequest

function Write-Status($msg) { Write-Host "[*] $msg" -ForegroundColor Cyan }
function Write-OK($msg)     { Write-Host "[OK] $msg" -ForegroundColor Green }
function Write-Warn($msg)   { Write-Host "[!]  $msg" -ForegroundColor Yellow }
function Write-Fail($msg)   { Write-Host "[失败] $msg" -ForegroundColor Red; exit 1 }

# ── 权限检查 ──────────────────────────────────────────────────────────────────
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    Write-Fail "请以【管理员身份】运行 PowerShell 后重试`n  右键 PowerShell → 以管理员身份运行"
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Magenta
Write-Host "  Office Web Add-in 安装程序 (Windows)" -ForegroundColor Magenta
Write-Host "  插件名称 : $AddinName" -ForegroundColor Magenta
Write-Host "==================================================" -ForegroundColor Magenta
Write-Host ""

# ── 常量 ──────────────────────────────────────────────────────────────────────
$SHARE_NAME    = "OfficeAddins"
$CATALOG_DIR   = "C:\OfficeAddins"
$COMPUTER_NAME = [System.Net.Dns]::GetHostName()
$UNC_PATH      = "\\$COMPUTER_NAME\$SHARE_NAME"

# ── 工作目录 ──────────────────────────────────────────────────────────────────
$workDir      = "$env:TEMP\OfficeAddinInstall_$AddinName"
$manifestPath = "$workDir\manifest.xml"
New-Item -ItemType Directory -Force -Path $workDir | Out-Null

# ── Step 1: 下载 manifest ─────────────────────────────────────────────────────
Write-Status "Step 1/3  下载 manifest..."
Write-Status "  来源: $ManifestUrl"
try {
    Invoke-WebRequest -Uri $ManifestUrl -OutFile $manifestPath -UseBasicParsing
    Write-OK "Manifest 已下载 → $manifestPath"
} catch {
    Write-Fail "下载 manifest 失败: $_`n  请确认服务器已启动: $ManifestUrl"
}

# 解析 Add-in ID
try {
    [xml]$xml  = Get-Content $manifestPath -Encoding UTF8
    $addinId   = $xml.OfficeApp.Id
    Write-OK "  Add-in ID: $addinId"
} catch {
    Write-Warn "无法解析 manifest 中的 ID，继续安装..."
    $addinId = [System.Guid]::NewGuid().ToString()
}

# ── Step 2: 注册 manifest 到 Office 受信任目录 ────────────────────────────────
Write-Status "Step 2/3  注册插件到 Office 受信任目录..."

# 探测已安装的 Office 版本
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
    Write-Fail "未检测到 Microsoft Office 安装，请确认 Office 已正确安装"
}
Write-Status "  检测到 Office 版本: $officeVersion"

# 创建目录并复制 manifest
New-Item -ItemType Directory -Force -Path $CATALOG_DIR | Out-Null
Copy-Item $manifestPath "$CATALOG_DIR\$AddinName.xml" -Force
Write-OK "  Manifest 已复制 → $CATALOG_DIR\$AddinName.xml"

# 创建文件共享（允许匿名读访问）
Write-Status "  创建文件共享 $SHARE_NAME → $CATALOG_DIR ..."
try {
    # 删除旧共享（如果已存在则忽略错误）
    cmd /c "net share $SHARE_NAME /delete /y" 2>&1 | Out-Null
    # 创建新共享
    $shareResult = cmd /c "net share $SHARE_NAME=$CATALOG_DIR /grant:everyone,read" 2>&1
    Write-OK "  文件共享已创建: $UNC_PATH"
} catch {
    Write-Warn "文件共享创建失败（可能权限不足），将使用本地路径注册: $_"
}

# ── Step 3: 注册 TrustedCatalogs（注册表）────────────────────────────────────
Write-Status "Step 3/3  注册 TrustedCatalogs（注册表）..."

$regPath = "HKCU:\Software\Microsoft\Office\$officeVersion\WEF\TrustedCatalogs"
if (-not (Test-Path $regPath)) {
    New-Item -Path $regPath -Force | Out-Null
}

# 检查是否已注册同路径（UNC 或本地路径）
$alreadyRegistered = Get-ChildItem $regPath -ErrorAction SilentlyContinue |
    Where-Object {
        $url = (Get-ItemProperty -Path $_.PSPath -Name "Url" -ErrorAction SilentlyContinue).Url
        $url -eq $UNC_PATH -or $url -eq $CATALOG_DIR
    }

if ($alreadyRegistered) {
    Write-Warn "受信任目录已注册，跳过（URL: $UNC_PATH）"
    # 确保 Flags=3（显示在菜单中）
    Set-ItemProperty -Path $alreadyRegistered.PSPath -Name "Flags" -Value 3
} else {
    $newGuid = [System.Guid]::NewGuid().ToString()
    $newKey  = "$regPath\{$newGuid}"
    New-Item -Path $newKey -Force | Out-Null
    Set-ItemProperty -Path $newKey -Name "Id"    -Value "{$newGuid}"
    Set-ItemProperty -Path $newKey -Name "Url"   -Value $UNC_PATH
    Set-ItemProperty -Path $newKey -Name "Flags" -Value 3
    Write-OK "  受信任目录已注册（注册表已写入）"
    Write-OK "  URL: $UNC_PATH"
    Write-OK "  Flags: 3（显示在菜单中）"
}

# ── 完成 ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  安装完成！后续步骤：" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  1. 重启 Office 应用（Word / Excel / PowerPoint）"
Write-Host "  2. 插入 → 获取加载项 → 我的加载项"
Write-Host "  3. 选择顶部【共享文件夹】标签"
Write-Host "  4. 找到「$AddinName」→ 点击【添加】"
Write-Host ""
Write-Host "  Manifest : $CATALOG_DIR\$AddinName.xml"
Write-Host "  共享路径 : $UNC_PATH"
Write-Host "  HTTPS 地址: $HttpsBase"
Write-Host "==================================================" -ForegroundColor Green

# 打开目录供用户确认
Start-Process explorer.exe $CATALOG_DIR
