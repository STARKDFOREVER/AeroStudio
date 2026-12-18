#!/usr/bin/env bash
# Build AeroStudio directly on top of official microsoft/vscode (Code - OSS) source
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VSCODE_DIR="${ROOT_DIR}/build/vscode-src"

echo "[1/5] Cloning official microsoft/vscode (shallow main)..."
if [ ! -d "${VSCODE_DIR}" ]; then
  git clone --depth 1 https://github.com/microsoft/vscode.git "${VSCODE_DIR}"
fi

echo "[2/5] Applying AeroStudio product.json (Open VSX + AeroStudio branding)..."
cp "${ROOT_DIR}/vscode-fork/product.aerostudio.json" "${VSCODE_DIR}/product.json"

echo "[3/5] Installing AeroStudio custom app icons (blue-ribbon A)..."
cp "${ROOT_DIR}/desktop-ide/assets/icon.ico" "${VSCODE_DIR}/resources/win32/code.ico" || true
cp "${ROOT_DIR}/desktop-ide/assets/icon.png" "${VSCODE_DIR}/resources/linux/code.png" || true

echo "[4/5] Bundling built-in AeroStudio Flight Controller Workbench extension..."
rm -rf "${VSCODE_DIR}/extensions/aerostudio-workbench"
cp -r "${ROOT_DIR}/vscode-fork/extensions/aerostudio-workbench" "${VSCODE_DIR}/extensions/aerostudio-workbench"

echo "[5/5] Building native Code - OSS Electron app..."
cd "${VSCODE_DIR}"
npm ci
npm run compile
echo "Done! Launch with: ./scripts/code.sh (Linux/macOS) or .\scripts\code.bat (Windows)"
echo "Package installers with: npm run gulp vscode-win32-x64 / vscode-darwin-arm64 / vscode-linux-x64"
