# AeroStudio 上游开源项目克隆与深度整合指南

本仓库采用 **“原生源码二次开发 + 内置扩展桥接”** 架构。你可以直接运行 `scripts/bootstrap_upstream_repos.sh` 拉取以下官方成熟开源项目到本地 `upstream/` 目录进行真实开发与编译：

| 领域 | 上游开源仓库 | 整合方式 |
| --- | --- | --- |
| **IDE 主框架** | `https://github.com/microsoft/vscode.git` | 应用 `vscode-fork/product.aerostudio.json`（切换 Open VSX + AeroStudio 品牌与蓝丝带 **A** 图标）并内置 `extensions/aerostudio-workbench/` |
| **飞控固件内核** | `https://github.com/PX4/PX4-Autopilot.git` | 通过 CMake/Ninja 交叉编译并与 `core/osal/` 对接 |
| **飞控固件内核** | `https://github.com/ArduPilot/ardupilot.git` | 通过 `waf` 与 Lua 脚本/SITL 仿真对接 |
| **地面站遥测** | `https://github.com/mavlink/qgroundcontrol.git` | MAVLink v2 UDP/串口遥测与任务航点协议复用 |
| **EDA / PCB** | `https://github.com/KiCad/kicad-source-mirror.git` | 通过 `kicad-cli` 导出 `.kicad_pcb`、DRC、BOM 与 CPL |
| **ROS 1/2 桥接** | `https://github.com/eclipse-zenoh/zenoh.git` | 使用 `zenoh-bridge-ros1` / `zenoh-bridge-ros2dds` 实现跨版本互通 |

## 一键拉取命令

```bash
# 仅拉取并注入 microsoft/vscode (推荐起步)
chmod +x scripts/bootstrap_upstream_repos.sh
./scripts/bootstrap_upstream_repos.sh vscode

# 拉取核心三件套 (VS Code + PX4 + Zenoh)
./scripts/bootstrap_upstream_repos.sh core

# 拉取全部 6 个上游开源项目 (注意磁盘空间 > 15GB)
./scripts/bootstrap_upstream_repos.sh all
```
