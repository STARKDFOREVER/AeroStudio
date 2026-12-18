# AeroStudio IDE v6.0.0 (Genuine Code - OSS)

基于官方 `microsoft/vscode`（Code - OSS）源码编译，严格遵循「**100% 保留成熟开源原产品 + 官方 API/CLI 增量集成**」架构。

## 核心更新内容
- **全栈 33 个成熟开源项目源码级接入（8 大领域 `upstream/`）**：
  - IDE & 原生 Agent：`microsoft/vscode`、`microsoft/vscode-copilot-chat`
  - ECAD & 模拟仿真：`KiCad 9`、`ngspice`
  - 3D 机械结构 CAD（ECAD ↔ MCAD）：`FreeCAD`、`OpenSCAD`
  - FPGA / HDL & 逻辑分析：`Yosys`、`Verilator`、`sigrok PulseView`
  - 飞控固件 & 协议：`PX4-Autopilot`、`ArduPilot`、`Betaflight`、`MAVLink`、`Micro-XRCE-DDS-Agent`
  - 地面站 / 3D 仿真 / 波形分析：`QGroundControl`、`Gazebo Harmonic (gz-sim)`、`PlotJuggler`、`PX4 Flight Review`
  - 全平台 MCU / 多 RTOS / 通用构建调试：`STM32CubeH7`、`ESP-IDF`、`Pico SDK`、`NuttX`、`Zephyr`、`FreeRTOS`、`RT-Thread`、`Rust Embassy`、`PlatformIO Core`、`OpenOCD`、`probe-rs`、`Cortex-Debug`
  - ROS 中间件 & 伴随 VM：`Eclipse Zenoh`、`zenoh-plugin-ros2dds`、`QEMU`
- **跨模块软硬件协同设计总线**：以 `aerostudio.project.json` 为单一数据源，一键生成 C/C++ 引脚头文件、Zephyr DeviceTree 与仿真/ROS 参数，自动审计引脚/电压/电源一致性并输出至原生「问题」面板，支持 `kicad-cli` 导出 3D STEP 给 FreeCAD。
- **原生 Copilot Agent 增量增强**：完整保留原生 Copilot 全部能力，新增 **6 套可插拔工程设计技能（`design-skills/`）**、**7 个原生 `vscode.lm.registerTool` 工具**、**`@aerostudio` 领域指令** 及仓库级 `.github/copilot-instructions.md`。
- **官方原厂芯片数据手册**：内置 12 款飞控核心芯片原厂 PDF 索引与 ETag/SHA-256 自动同步检查。
