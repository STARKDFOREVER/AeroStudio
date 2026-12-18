# AeroStudio v1.0.0

全栈无人机飞控集成开发环境（IDE / EDA / 仿真 / 官网芯片手册同步 / 伴随计算机虚拟化）。

## 📦 安装包说明
- **Windows 安装版**：`AeroStudio-Setup-1.0.0.exe`（NSIS 向导安装，自动创建桌面与开始菜单快捷方式）
- **Windows 便携版**：`AeroStudio-1.0.0-Portable.exe`（免安装单文件，双击即用）
- **macOS / Linux**：同步提供 `.dmg`、`.AppImage` 与 `.deb`

## ✅ 本版本已实现功能清单
1. **VS Code 风格工作台与原生扩展体系**
   - 7 套原生 VS Code 配色主题（Dark Modern / Dark+ / Light Modern / GitHub Dark / One Dark Pro / Tokyo Night / Monokai），支持 `Ctrl+K Ctrl+T` 悬停/方向键实时预览。
   - 5 种界面显示语言（简体中文 / English / 繁體中文 / 日本語 / Deutsch，`Ctrl+Shift+L`）与 12 种编程语言模式词法高亮（C++20 / C / Rust / Python / TypeScript / Lua / CMake / YAML / JSON / Shell / XML·URDF / Markdown，`Ctrl+K M`）。
   - 原生顶栏下拉子菜单、左下角齿轮菜单、编辑器右键菜单、按类分组自动切换标签页（代码/硬件、电路/3D、仿真/日志、调试/VM）、`Ctrl+P` 快速搜索与 Open VSX 插件市场详情页。
   - 附带基于官方 `microsoft/vscode` 生成的 `vscode-fork/` 补丁与原生内置扩展框架。
2. **飞控 C++20 内核、多 RTOS 与硬件校验（已通过 `make test`）**
   - 8-RTOS OSAL 抽象层（NuttX / ChibiOS / Zephyr / FreeRTOS / RT-Thread / Bare-Metal / Rust Embassy / PREEMPT_RT Linux）。
   - STM32H743/F405/F722/G474、ESP32-S3、RP2350 等 14 款飞控 MCU 与 21 款传感器目录、Pinmux/DMA/SPI 冲突校验。
3. **官网芯片手册直连与自动更新引擎**
   - 内置 ST / TDK InvenSense / Bosch Sensortec / Espressif / Raspberry Pi / TE / u-blox 12 份原厂 PDF 直链（`datasheets/registry.json`）。
   - 桌面版启动时自动拉起 `tools/datasheet_updater.py --serve` 本地桥接，支持 HTTP `ETag` / `Last-Modified` / SHA-256 增量校验、版本归档与自定义添加官网手册源。
4. **EDA / SPICE / 仿真 / 伴随计算机 / AI Agent**
   - 对标 KiCad 9 PCBnew + LTspice 24、STM32CubeMX、Gazebo Harmonic、QGroundControl、Blackbox Explorer 与 VMware Workstation Pro 的多模块专业布局。
   - 支持 **自主导入任意 OpenAI 兼容 Agent API**（DeepSeek / OpenAI / Qwen / vLLM / Ollama）并直接发起真实对话请求，同时附带 `agent/mcp_fc_server.py` 本地 MCP 服务。
