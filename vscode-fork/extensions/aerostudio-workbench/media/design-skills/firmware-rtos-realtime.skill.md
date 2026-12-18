---
name: firmware-rtos-realtime
description: 多芯片 (STM32H7/ESP32-S3/RP2350) 与多 RTOS (NuttX/Zephyr/FreeRTOS/RT-Thread/Embassy) 硬实时飞控固件架构技能
---
# 硬实时飞控固件与跨平台兼容设计技能

1. **硬实时中断与 DMA 规范**：
   - IMU 采样（SPI1/SPI2 1kHz–8kHz）必须走 DMA + EXTI Data-Ready 中断，严禁在控制环内轮询阻塞或动态 `malloc/free`。
   - 姿态/角速度控制线程优先级高于通信（MAVLink/USB/SD 日志），启用优先级继承互斥锁防止优先级反转。
2. **跨芯片/跨 RTOS 兼容抽象（HAL/OSAL）**：
   - 所有引脚宏与外设映射统一从 `aerostudio.project.json` 自动生成（`generated/include/aerostudio_board_pins.h` 与 `generated/dts/aerostudio_board.overlay`），禁止在业务逻辑中硬编码 `GPIOA` / 引脚号。
   - 支持在同一套上层控制算法下切换 `STM32CubeH7`、`esp-idf`、`pico-sdk` 及 `NuttX / Zephyr / FreeRTOS / RT-Thread / Embassy`。
3. **硬件调试验证**：使用 `.vscode/launch.json` 中的 `Cortex-Debug (OpenOCD + SWO)` 或 `probe-rs (RTT)` 实测主控循环最坏执行时间（WCET < 250µs @ 1kHz）。
