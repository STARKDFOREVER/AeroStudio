param(
    [string]$AppBuildDir = "upstream\VSCode-win32-x64",
    [string]$RepoRoot = "."
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$resourcesDir = Join-Path $AppBuildDir "resources"
$tcRoot = Join-Path $resourcesDir "aerostudio-toolchain"
$nativeDir = Join-Path $resourcesDir "aerostudio-native"
New-Item -ItemType Directory -Force -Path $tcRoot | Out-Null
New-Item -ItemType Directory -Force -Path $nativeDir | Out-Null

# 1. Compile AeroStudio Native Win32 HWND Dock Host using built-in Windows .NET csc.exe
$dockCs = Join-Path $RepoRoot "native\aerostudio-dock\AeroStudioDock.cs"
$dockExe = Join-Path $nativeDir "aerostudio-dock.exe"
$cscCandidates = @(
    "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)
$csc = $cscCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($csc -and (Test-Path $dockCs)) {
    Write-Host "[AeroStudio] Compiling native Win32 HWND dock host -> $dockExe" -ForegroundColor Cyan
    & $csc /nologo /optimize+ /target:exe /out:$dockExe $dockCs
} else {
    Write-Warning "csc.exe or AeroStudioDock.cs not found; skipping native dock compilation."
}

$tmpDir = Join-Path $env:TEMP "aerostudio-tc-dl"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

function Install-PortableZip {
    param(
        [string]$Name,
        [string]$Url,
        [string]$DestSubdir,
        [bool]$StripTopFolder = $true
    )
    $zipPath = Join-Path $tmpDir "$Name.zip"
    $extractTmp = Join-Path $tmpDir "$Name-extract"
    $finalDir = Join-Path $tcRoot $DestSubdir

    Write-Host "[AeroStudio] Downloading offline toolchain: $Name ..." -ForegroundColor Cyan
    try {
        Invoke-WebRequest -Uri $Url -OutFile $zipPath -UseBasicParsing
        if (Test-Path $extractTmp) { Remove-Item -Recurse -Force $extractTmp }
        Expand-Archive -Path $zipPath -DestinationPath $extractTmp -Force
        if (Test-Path $finalDir) { Remove-Item -Recurse -Force $finalDir }
        if ($StripTopFolder) {
            $sub = Get-ChildItem -Path $extractTmp -Directory | Select-Object -First 1
            if ($sub) {
                Move-Item -Path $sub.FullName -Destination $finalDir
            } else {
                Move-Item -Path $extractTmp -Destination $finalDir
            }
        } else {
            Move-Item -Path $extractTmp -Destination $finalDir
        }
        Write-Host "[AeroStudio] Bundled $Name -> $finalDir" -ForegroundColor Green
    } catch {
        Write-Warning "Failed to bundle $Name from $Url : $($_.Exception.Message)"
    }
}

# 2. Bundle portable official embedded toolchains for zero-setup offline Windows installer
Install-PortableZip -Name "ninja" `
    -Url "https://github.com/ninja-build/ninja/releases/download/v1.12.1/ninja-win.zip" `
    -DestSubdir "ninja" `
    -StripTopFolder $false

Install-PortableZip -Name "cmake" `
    -Url "https://github.com/Kitware/CMake/releases/download/v3.31.6/cmake-3.31.6-windows-x86_64.zip" `
    -DestSubdir "cmake" `
    -StripTopFolder $true

Install-PortableZip -Name "openocd" `
    -Url "https://github.com/xpack-dev-tools/openocd-xpack/releases/download/v0.12.0-4/xpack-openocd-0.12.0-4-win32-x64.zip" `
    -DestSubdir "openocd" `
    -StripTopFolder $true

Install-PortableZip -Name "arm-gcc" `
    -Url "https://developer.arm.com/-/media/Files/downloads/gnu/13.3.rel1/binrel/arm-gnu-toolchain-13.3.rel1-mingw-w64-i686-arm-none-eabi.zip" `
    -DestSubdir "arm-gcc" `
    -StripTopFolder $true

# 3. Write manifest for AeroStudio IDE toolchain discovery
$manifest = @{
    bundledAt = (Get-Date).ToString("o")
    toolchains = @{
        armGcc = (Test-Path (Join-Path $tcRoot "arm-gcc\bin\arm-none-eabi-gcc.exe"))
        cmake = (Test-Path (Join-Path $tcRoot "cmake\bin\cmake.exe"))
        ninja = (Test-Path (Join-Path $tcRoot "ninja\ninja.exe"))
        openocd = (Test-Path (Join-Path $tcRoot "openocd\bin\openocd.exe"))
        nativeDock = (Test-Path $dockExe)
    }
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $tcRoot "toolchain-manifest.json") -Value $manifest -Encoding UTF8
Write-Host "[AeroStudio] Offline toolchain bundle manifest written." -ForegroundColor Green
