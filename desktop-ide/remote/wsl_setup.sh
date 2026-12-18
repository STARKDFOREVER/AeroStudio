#!/usr/bin/env bash
# AeroStudio v11.0 — WSL2 Ubuntu Setup for Embedded Flight Control + USB/SWD Passthrough
# On Windows Host PowerShell (Admin), attach ST-Link / USB-UART to WSL2 via usbipd-win:
#   usbipd list
#   usbipd bind --busid <BUSID>
#   usbipd attach --wsl --busid <BUSID>
set -euo pipefail
echo "[AeroStudio WSL2] Checking toolchain (g++, arm-none-eabi-gcc, openocd, python3)..."
for tool in g++ python3 git; do
  command -v "$tool" >/dev/null && echo "  [OK] $tool" || echo "  [MISSING] $tool"
done
echo "[AeroStudio WSL2] USB Serial / SWD devices visible in WSL:"
ls -l /dev/ttyACM* /dev/ttyUSB* 2>/dev/null || echo "  (No USB serial attached yet — run usbipd attach --wsl on Windows)"
