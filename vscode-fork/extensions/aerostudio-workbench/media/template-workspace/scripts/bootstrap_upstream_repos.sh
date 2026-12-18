#!/usr/bin/env bash
# AeroStudio Source-Level Integration Script (33 Mature Open-Source Repos across 8 Domains)
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPSTREAM_DIR="${ROOT_DIR}/upstream"
PATCH_DIR="${ROOT_DIR}/patches"
mkdir -p "${UPSTREAM_DIR}" "${PATCH_DIR}"

declare -A REPOS=(
  ["vscode"]="https://github.com/microsoft/vscode.git"
  ["vscode-copilot-chat"]="https://github.com/microsoft/vscode-copilot-chat.git"
  ["kicad"]="https://github.com/KiCad/kicad-source-mirror.git"
  ["ngspice"]="https://github.com/imr/ngspice.git"
  ["FreeCAD"]="https://github.com/FreeCAD/FreeCAD.git"
  ["openscad"]="https://github.com/openscad/openscad.git"
  ["yosys"]="https://github.com/YosysHQ/yosys.git"
  ["verilator"]="https://github.com/verilator/verilator.git"
  ["pulseview"]="https://github.com/sigrokproject/pulseview.git"
  ["PX4-Autopilot"]="https://github.com/PX4/PX4-Autopilot.git"
  ["ardupilot"]="https://github.com/ArduPilot/ardupilot.git"
  ["betaflight"]="https://github.com/betaflight/betaflight.git"
  ["mavlink"]="https://github.com/mavlink/mavlink.git"
  ["Micro-XRCE-DDS-Agent"]="https://github.com/eProsima/Micro-XRCE-DDS-Agent.git"
  ["qgroundcontrol"]="https://github.com/mavlink/qgroundcontrol.git"
  ["gz-sim"]="https://github.com/gazebosim/gz-sim.git"
  ["PlotJuggler"]="https://github.com/facontidavide/PlotJuggler.git"
  ["flight_review"]="https://github.com/PX4/flight_review.git"
  ["STM32CubeH7"]="https://github.com/STMicroelectronics/STM32CubeH7.git"
  ["esp-idf"]="https://github.com/espressif/esp-idf.git"
  ["pico-sdk"]="https://github.com/raspberrypi/pico-sdk.git"
  ["nuttx"]="https://github.com/apache/nuttx.git"
  ["zephyr"]="https://github.com/zephyrproject-rtos/zephyr.git"
  ["FreeRTOS-Kernel"]="https://github.com/FreeRTOS/FreeRTOS-Kernel.git"
  ["rt-thread"]="https://github.com/RT-Thread/rt-thread.git"
  ["embassy"]="https://github.com/embassy-rs/embassy.git"
  ["platformio-core"]="https://github.com/platformio/platformio-core.git"
  ["openocd"]="https://github.com/openocd-org/openocd.git"
  ["probe-rs"]="https://github.com/probe-rs/probe-rs.git"
  ["cortex-debug"]="https://github.com/Marus/cortex-debug.git"
  ["zenoh"]="https://github.com/eclipse-zenoh/zenoh.git"
  ["zenoh-plugin-ros2dds"]="https://github.com/eclipse-zenoh/zenoh-plugin-ros2dds.git"
  ["qemu"]="https://github.com/qemu/qemu.git"
)

clone_one() {
  local name="$1"
  local url="${REPOS[$name]:-}"
  [ -n "${url}" ] || { echo "[ERR] Unknown repo: ${name}"; exit 1; }
  local dest="${UPSTREAM_DIR}/${name}"
  if [ -d "${dest}/.git" ] || [ -f "${dest}/.git" ]; then
    echo "[OK] ${name} already present at ${dest}"
  else
    echo "[CLONE] ${name} <- ${url}"
    git clone --depth 1 "${url}" "${dest}"
  fi
  if [ -d "${PATCH_DIR}/${name}" ]; then
    for p in "${PATCH_DIR}/${name}"/*.patch; do
      [ -e "$p" ] || continue
      git -C "${dest}" apply --check "$p" 2>/dev/null && git -C "${dest}" apply "$p"
    done
  fi
  if [ "${name}" = "vscode" ]; then
    cp "${ROOT_DIR}/vscode-fork/product.aerostudio.json" "${dest}/product.json"
    rm -rf "${dest}/extensions/aerostudio-workbench"
    cp -r "${ROOT_DIR}/vscode-fork/extensions/aerostudio-workbench" "${dest}/extensions/aerostudio-workbench"
    cp "${ROOT_DIR}/desktop-ide/assets/icon.ico" "${dest}/resources/win32/code.ico" || true
    cp "${ROOT_DIR}/desktop-ide/assets/icon.png" "${dest}/resources/linux/code.png" || true
  fi
}

run_list() { for r in "$@"; do clone_one "$r"; done; }

TARGET="${1:-all}"
case "${TARGET}" in
  ide) run_list vscode vscode-copilot-chat ;;
  eda) run_list kicad ngspice ;;
  mcad) run_list FreeCAD openscad ;;
  hdl) run_list yosys verilator pulseview ;;
  flight) run_list PX4-Autopilot ardupilot betaflight mavlink Micro-XRCE-DDS-Agent ;;
  sim) run_list qgroundcontrol gz-sim PlotJuggler flight_review ;;
  mcu) run_list STM32CubeH7 esp-idf pico-sdk nuttx zephyr FreeRTOS-Kernel rt-thread embassy platformio-core openocd probe-rs cortex-debug ;;
  ros) run_list zenoh zenoh-plugin-ros2dds qemu ;;
  all) run_list vscode vscode-copilot-chat kicad ngspice FreeCAD openscad yosys verilator pulseview PX4-Autopilot ardupilot betaflight mavlink Micro-XRCE-DDS-Agent qgroundcontrol gz-sim PlotJuggler flight_review STM32CubeH7 esp-idf pico-sdk nuttx zephyr FreeRTOS-Kernel rt-thread embassy platformio-core openocd probe-rs cortex-debug zenoh zenoh-plugin-ros2dds qemu ;;
  *)   clone_one "${TARGET}" ;;
esac
echo "[DONE] Source bootstrap completed for: ${TARGET}"
