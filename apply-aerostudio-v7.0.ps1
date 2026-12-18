param(
    [string]$InstallDir = ""
)

$ErrorActionPreference = "Stop"

$candidates = @()
if ($InstallDir -ne "") {
    $candidates += (Join-Path $InstallDir "resources\app")
    $candidates += $InstallDir
}
$candidates += @(
    "F:\application\AeroStudio\resources\app",
    (Join-Path $env:LOCALAPPDATA "Programs\AeroStudio\resources\app"),
    "C:\Program Files\AeroStudio\resources\app"
)

$targetApp = $null
foreach ($c in $candidates) {
    if ($c -and (Test-Path (Join-Path $c "extensions"))) {
        $targetApp = $c
        break
    }
}

if (-not $targetApp) {
    Write-Error "未自动找到 AeroStudio 安装目录。请使用 -InstallDir 参数指定，例如：powershell -ExecutionPolicy Bypass -File .\apply-aerostudio-v7.0.ps1 -InstallDir 'F:\application\AeroStudio'"
    exit 1
}

$resourcesDir = Split-Path -Parent $targetApp
$srcExt = Join-Path $PSScriptRoot "vscode-fork\extensions\aerostudio-workbench"
$dstExt = Join-Path $targetApp "extensions\aerostudio-workbench"

Write-Host "[AeroStudio v7.0.0] 检测到安装目录: $targetApp" -ForegroundColor Cyan
if (Test-Path $dstExt) { Remove-Item -Recurse -Force $dstExt }
Copy-Item -Recurse -Force $srcExt $dstExt

# Compile Win32 Native HWND Dock Host directly into resources\aerostudio-native\aerostudio-dock.exe
$nativeDir = Join-Path $resourcesDir "aerostudio-native"
New-Item -ItemType Directory -Force -Path $nativeDir | Out-Null
$dockCs = Join-Path $PSScriptRoot "native\aerostudio-dock\AeroStudioDock.cs"
$dockExe = Join-Path $nativeDir "aerostudio-dock.exe"
$csc = @("C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe", "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($csc -and (Test-Path $dockCs)) {
    Write-Host "[AeroStudio v7.0.0] 正在编译 Win32 原生窗口嵌入引擎 -> $dockExe" -ForegroundColor Cyan
    & $csc /nologo /optimize+ /target:exe /out:$dockExe $dockCs
}

Write-Host ""
Write-Host "[OK] AeroStudio v7.0.0 已热更新完成（含原生 Win32 窗口嵌入宿主）！" -ForegroundColor Green
Write-Host "请重启 AeroStudio（或按 Ctrl+Shift+P 运行 Developer: Reload Window）。" -ForegroundColor Yellow
