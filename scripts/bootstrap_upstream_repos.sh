#!/usr/bin/env bash
# AeroStudio Real Upstream Open-Source Clone & Integration Script
# Clones official mature open-source repositories locally into upstream/ for true native development
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPSTREAM_DIR="${ROOT_DIR}/upstream"
mkdir -p "${UPSTREAM_DIR}"

clone_repo() {
  local name="$1"
  local url="$2"
  local branch="${3:-}"
  local dest="${UPSTREAM_DIR}/${name}"
  if [ -d "${dest}/.git" ]; then
    echo "[SKIP] ${name} already cloned at ${dest}"
  else
    echo "[CLONE] ${name} <- ${url}"
    if [ -n "${branch}" ]; then
      git clone --depth 1 --branch "${branch}" "${url}" "${dest}"
    else
      git clone --depth 1 "${url}" "${dest}"
    fi
  fi
}

TARGET="${1:-core}"

case "${TARGET}" in
  vscode)
    clone_repo "vscode" "https://github.com/microsoft/vscode.git"
    cp "${ROOT_DIR}/vscode-fork/product.aerostudio.json" "${UPSTREAM_DIR}/vscode/product.json"
    rm -rf "${UPSTREAM_DIR}/vscode/extensions/aerostudio-workbench"
    cp -r "${ROOT_DIR}/vscode-fork/extensions/aerostudio-workbench" "${UPSTREAM_DIR}/vscode/extensions/aerostudio-workbench"
    cp "${ROOT_DIR}/desktop-ide/assets/icon.ico" "${UPSTREAM_DIR}/vscode/resources/win32/code.ico" || true
    cp "${ROOT_DIR}/desktop-ide/assets/icon.png" "${UPSTREAM_DIR}/vscode/resources/linux/code.png" || true
    echo "[OK] VS Code (Code - OSS) patched with AeroStudio branding & built-in extension."
    ;;
  core)
    clone_repo "vscode" "https://github.com/microsoft/vscode.git"
    clone_repo "PX4-Autopilot" "https://github.com/PX4/PX4-Autopilot.git"
    clone_repo "zenoh" "https://github.com/eclipse-zenoh/zenoh.git"
    echo "[OK] Core upstream repositories cloned into ${UPSTREAM_DIR}."
    ;;
  all)
    clone_repo "vscode" "https://github.com/microsoft/vscode.git"
    clone_repo "PX4-Autopilot" "https://github.com/PX4/PX4-Autopilot.git"
    clone_repo "ardupilot" "https://github.com/ArduPilot/ardupilot.git"
    clone_repo "qgroundcontrol" "https://github.com/mavlink/qgroundcontrol.git"
    clone_repo "kicad" "https://github.com/KiCad/kicad-source-mirror.git"
    clone_repo "zenoh" "https://github.com/eclipse-zenoh/zenoh.git"
    echo "[OK] All upstream open-source repositories cloned into ${UPSTREAM_DIR}."
    ;;
  *)
    echo "Usage: $0 [vscode|core|all]"
    exit 1
    ;;
esac
