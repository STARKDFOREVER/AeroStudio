param([string]$Target = "all")
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$UpstreamDir = Join-Path $RootDir "upstream"
New-Item -ItemType Directory -Force -Path $UpstreamDir | Out-Null

$Repos = [ordered]@{
  "vscode" = "https://github.com/microsoft/vscode.git"
  "vscode-copilot-chat" = "https://github.com/microsoft/vscode-copilot-chat.git"
  "kicad" = "https://github.com/KiCad/kicad-source-mirror.git"
  "ngspice" = "https://github.com/imr/ngspice.git"
  "FreeCAD" = "https://github.com/FreeCAD/FreeCAD.git"
  "openscad" = "https://github.com/openscad/openscad.git"
  "yosys" = "https://github.com/YosysHQ/yosys.git"
  "verilator" = "https://github.com/verilator/verilator.git"
  "pulseview" = "https://github.com/sigrokproject/pulseview.git"
  "PX4-Autopilot" = "https://github.com/PX4/PX4-Autopilot.git"
  "ardupilot" = "https://github.com/ArduPilot/ardupilot.git"
  "betaflight" = "https://github.com/betaflight/betaflight.git"
  "mavlink" = "https://github.com/mavlink/mavlink.git"
  "Micro-XRCE-DDS-Agent" = "https://github.com/eProsima/Micro-XRCE-DDS-Agent.git"
  "qgroundcontrol" = "https://github.com/mavlink/qgroundcontrol.git"
  "gz-sim" = "https://github.com/gazebosim/gz-sim.git"
  "PlotJuggler" = "https://github.com/facontidavide/PlotJuggler.git"
  "flight_review" = "https://github.com/PX4/flight_review.git"
  "STM32CubeH7" = "https://github.com/STMicroelectronics/STM32CubeH7.git"
  "esp-idf" = "https://github.com/espressif/esp-idf.git"
  "pico-sdk" = "https://github.com/raspberrypi/pico-sdk.git"
  "nuttx" = "https://github.com/apache/nuttx.git"
  "zephyr" = "https://github.com/zephyrproject-rtos/zephyr.git"
  "FreeRTOS-Kernel" = "https://github.com/FreeRTOS/FreeRTOS-Kernel.git"
  "rt-thread" = "https://github.com/RT-Thread/rt-thread.git"
  "embassy" = "https://github.com/embassy-rs/embassy.git"
  "platformio-core" = "https://github.com/platformio/platformio-core.git"
  "openocd" = "https://github.com/openocd-org/openocd.git"
  "probe-rs" = "https://github.com/probe-rs/probe-rs.git"
  "cortex-debug" = "https://github.com/Marus/cortex-debug.git"
  "zenoh" = "https://github.com/eclipse-zenoh/zenoh.git"
  "zenoh-plugin-ros2dds" = "https://github.com/eclipse-zenoh/zenoh-plugin-ros2dds.git"
  "qemu" = "https://github.com/qemu/qemu.git"
}
$Groups = @{
  "ide" = @("vscode", "vscode-copilot-chat")
  "eda" = @("kicad", "ngspice")
  "mcad" = @("FreeCAD", "openscad")
  "hdl" = @("yosys", "verilator", "pulseview")
  "flight" = @("PX4-Autopilot", "ardupilot", "betaflight", "mavlink", "Micro-XRCE-DDS-Agent")
  "sim" = @("qgroundcontrol", "gz-sim", "PlotJuggler", "flight_review")
  "mcu" = @("STM32CubeH7", "esp-idf", "pico-sdk", "nuttx", "zephyr", "FreeRTOS-Kernel", "rt-thread", "embassy", "platformio-core", "openocd", "probe-rs", "cortex-debug")
  "ros" = @("zenoh", "zenoh-plugin-ros2dds", "qemu")
  "all" = @($Repos.Keys)
}
$List = if ($Groups.ContainsKey($Target)) { $Groups[$Target] } elseif ($Repos.Contains($Target)) { @($Target) } else { throw "Unknown target: $Target" }
foreach ($name in $List) {
  $dest = Join-Path $UpstreamDir $name
  if (Test-Path (Join-Path $dest ".git")) {
    Write-Host "[OK] $name already present" -ForegroundColor Green
  } else {
    Write-Host "[CLONE] $name <- $($Repos[$name])" -ForegroundColor Cyan
    git clone --depth 1 $Repos[$name] $dest
  }
}
Write-Host "[DONE] Source bootstrap completed for: $Target" -ForegroundColor Green
