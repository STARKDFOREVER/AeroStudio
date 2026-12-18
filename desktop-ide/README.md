# AeroForge Desktop IDE (Eclipse Theia + Vue 3 + Pluggable ROS 1 / ROS 2)

## Quick Start (Local Machine with Node.js >= 20)
```bash
cd desktop-ide
npm install
npm run build
npm run start
```

## Architecture
- `electron-app/`: **Eclipse Theia Electron** shell with Monaco Editor, LSP/DAP (SWD/GDB), Git/GitHub, Integrated Terminal, Search, and **Open VSX Registry** (`https://open-vsx.org`).
- `aeroforge-theia-ext/`: Native Theia Extension registering menus, commands, and Vue 3 Webview hosts without forking VS Code.
- `webview-vue/`: **Vue 3 + Pinia + Three.js** frontend for high-density visual panels (4-layer PCB/SPICE, Pinmux/DMA, URDF 3D, 6-DoF/Blackbox FFT).
- `plugins/`: Modular, independently installable `.vsix` plugins for **ROS 1 (Melodic/Noetic)**, **ROS 2 (Foxy/Humble/Jazzy/Kilted)**, and **ROS 1 <-> ROS 2 Zenoh Bridge** — engineers install only what their vehicle stack needs.
