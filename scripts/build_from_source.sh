#!/usr/bin/env bash
# AeroStudio Unified Source-Level Builder (22 Open-Source Upstream Repos)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPSTREAM_DIR="${ROOT_DIR}/upstream"
REPO="${1:-}"

if [ -z "${REPO}" ]; then
  echo "Usage: $0 <repo_name>"
  exit 1
fi

DIR="${UPSTREAM_DIR}/${REPO}"
if [ ! -d "${DIR}" ]; then
  bash "${ROOT_DIR}/scripts/bootstrap_upstream_repos.sh" "${REPO}"
fi

cd "${DIR}"
case "${REPO}" in
  vscode)
    corepack enable && corepack prepare --activate
    pnpm install --frozen-lockfile && pnpm run compile ;;
  vscode-copilot-chat|cortex-debug)
    npm ci && npm run compile ;;
  kicad|qgroundcontrol|gz-sim|PlotJuggler|Micro-XRCE-DDS-Agent)
    cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
    cmake --build build -j"$(nproc)" ;;
  PX4-Autopilot)
    make px4_sitl_default ;;
  ardupilot)
    ./waf configure --board sitl && ./waf copter ;;
  betaflight)
    make arm_sdk_install || true
    make STM32H743 ;;
  mavlink)
    python3 -m pip install -r pymavlink/requirements.txt || true
    python3 -m pymavlink.tools.mavgen --lang=C --wire-protocol=2.0 --output=generated/include/mavlink/v2.0 message_definitions/v1.0/common.xml ;;
  flight_review)
    python3 -m pip install -r app/requirements.txt
    echo "[OK] Run with: python3 app/serve.py" ;;
  ngspice)
    ./autogen.sh && mkdir -p build && cd build
    ../configure --with-ngshared --enable-xspice --enable-cider --disable-debug
    make -j"$(nproc)" ;;
  STM32CubeH7)
    echo "[OK] Header/HAL/LL source library ready at ${DIR} (no standalone binary build needed)." ;;
  nuttx)
    echo "[OK] Configure target board with: ./tools/configure.sh <board>:<config> && make -j\$(nproc)" ;;
  zephyr)
    echo "[OK] Build target board with: west build -b <board> samples/hello_world" ;;
  openocd)
    ./bootstrap && ./configure --enable-stlink --enable-cmsis-dap && make -j"$(nproc)" ;;
  probe-rs|zenoh|zenoh-plugin-ros2dds)
    cargo build --release ;;
  qemu)
    mkdir -p build && cd build
    ../configure --target-list=x86_64-softmmu,arm-softmmu,aarch64-softmmu
    make -j"$(nproc)" ;;
  *)
    echo "[ERR] Unsupported repo: ${REPO}"
    exit 1 ;;
esac
echo "[OK] Source build completed for ${REPO}"
