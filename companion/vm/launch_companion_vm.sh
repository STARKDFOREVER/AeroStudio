#!/usr/bin/env bash
# AeroForge FC Suite v4.0 — Real QEMU Linux Companion Computer VM Launcher
# Boots any user-supplied ARM64/x86_64 Linux image (.qcow2/.img/.iso) and binds
# a virtual UART + UDP bridge to AeroForge SITL (MAVLink 14540 / uXRCE-DDS 8888).
set -euo pipefail

IMAGE="${1:-./images/ubuntu-24.04-ros2-jazzy-arm64.qcow2}"
ARCH="${2:-aarch64}"
RAM_MB="${3:-4096}"
VCPUS="${4:-4}"

if [[ ! -f "$IMAGE" ]]; then
  echo "[AeroForge VM] Image not found: $IMAGE"
  echo "Usage: $0 <path-to-linux-image.qcow2|.img|.iso> [aarch64|x86_64] [RAM_MB] [VCPUS]"
  exit 1
fi

echo "[AeroForge VM] Booting $IMAGE ($ARCH, ${VCPUS} vCPU, ${RAM_MB} MB RAM)..."
echo "[AeroForge VM] SSH: localhost:2222 | Foxglove WS: localhost:8765 | FC Bridge: tcp:127.0.0.1:5760"

if [[ "$ARCH" == "aarch64" ]]; then
  exec qemu-system-aarch64 \
    -machine virt -cpu cortex-a76 -smp "$VCPUS" -m "$RAM_MB" \
    -nographic \
    -drive "file=$IMAGE,if=virtio,cache=writeback" \
    -netdev "user,id=net0,hostfwd=tcp::2222-:22,hostfwd=tcp::8765-:8765,hostfwd=udp::8888-:8888" \
    -device virtio-net-pci,netdev=net0 \
    -chardev "socket,id=fc_uart,host=127.0.0.1,port=5760,server=on,wait=off" \
    -device virtio-serial-pci \
    -device virtserialport,chardev=fc_uart,name=aeroforge.fc.uart0
else
  exec qemu-system-x86_64 \
    -enable-kvm -cpu host -smp "$VCPUS" -m "$RAM_MB" \
    -nographic \
    -drive "file=$IMAGE,if=virtio,cache=writeback" \
    -netdev "user,id=net0,hostfwd=tcp::2222-:22,hostfwd=tcp::8765-:8765,hostfwd=udp::8888-:8888" \
    -device virtio-net-pci,netdev=net0 \
    -chardev "socket,id=fc_uart,host=127.0.0.1,port=5760,server=on,wait=off" \
    -device virtio-serial-pci \
    -device virtserialport,chardev=fc_uart,name=aeroforge.fc.uart0
fi
