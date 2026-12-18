# AeroStudio Suite — 模块化无人机飞控嵌入式开发与仿真套件

AeroForge 是一套面向**多架构自由搭配、硬件串口/USB 调试、强化多协议通信与 6-DoF 仿真验证**的全栈开源风格飞控开发框架（C++20 核心 + Python 硬件调试工具）。

## 目录结构

- `core/math/vec_quat.hpp` — 向量、四元数、SO(3) 姿态旋转与欧拉角数学库（零动态分配）
- `core/bus/topic_bus.hpp` — 类 uORB 无锁类型安全发布-订阅消息总线
- `core/hal/hal_interfaces.hpp` — 统一硬件抽象层（Clock/IMU/Baro/GNSS/Actuator/Transport）与板卡配置表
- `core/filters/filters.hpp` — 可插拔滤波链（PT1、Biquad LPF、Dynamic Notch、双向 DShot RPM 谐波陷波）
- `core/estimators/estimators.hpp` — 运行时可热切换状态估计器（Complementary / Mahony / ES-EKF）
- `core/controllers/controllers.hpp` — 运行时可热切换控制器（Cascaded PID / INDI）与多机型混控器（Quad-X / Hex-X / Fixed-Wing / VTOL）
- `core/safety/commander.hpp` — PX4/ArduPilot 风格 Commander 上锁/解锁状态机、8 项飞前安全自检与电子围栏失控保护
- `core/mission/navigator.hpp` — 航点任务规划器（Takeoff / Waypoint / Loiter / RTL / Land）
- `core/comms/comms_stack.hpp` — 强化通信栈（POSIX Serial/USB-CDC、UDP、Loopback 传输层；MAVLink v2、CRSF、COBS+CRC32 编解码；多链路主备自动切换路由器 CommRouter）
- `sim/physics_6dof.hpp` — 六自由度刚体动力学、电机一阶惯性、传感器噪声/零偏、风场与单电机故障注入
- `boards/stm32h743/board_stm32h743.hpp` — STM32H743/H753 硬件引脚、SPI DMA、双向 DShot600 与 FDCAN 适配层
- `apps/aeroforge_cli.cpp` — 全功能 CLI：自由搭配 SITL 仿真、算法横向评测、通信容错压测、硬件串口↔UDP 桥接抓包
- `tools/serial_debugger.py` — 跨平台 Python 硬件串口/USB-CDC 调试终端与日志绘图工具

## 快速编译与运行

```bash
make
# 1. 自由搭配仿真（切换构型 / 估计器 / 控制器 / 注入风场与故障）
./build/aeroforge_cli --mode sim --airframe quad_x --estimator es_ekf --controller cascaded_pid --wind 2.5 --out flight_log.csv

# 2. 一键横向对比所有 估计器 × 控制器 组合
./build/aeroforge_cli --mode benchmark

# 3. 强化通信栈压测（MAVLink v2 CRC、CRSF 16通道、COBS+CRC32、主备链路自动切换）
./build/aeroforge_cli --mode comm-test

# 4. 真实硬件 USB-CDC / 串口连接与 MAVLink UDP 桥接（直连 QGroundControl）
./build/aeroforge_cli --mode bridge --port /dev/ttyACM0 --baud 921600 --udp 127.0.0.1:14550
```

## v4.0 Engineering Additions (Multi-OS + Companion VM + Pinmux/DMA)
- `core/osal/osal.hpp`: Unified C++20 OS Abstraction Layer supporting 8 flight-controller OS targets (`Apache NuttX`, `ChibiOS/RT`, `Zephyr RTOS`, `FreeRTOS`, `RT-Thread`, `Bare-Metal DMA-ISR`, `Rust Embassy/RTIC`, `PREEMPT_RT Linux`).
- `core/osal/rust_embassy_fc.rs`: Embedded Rust (`embassy-executor`) zero-cost async 4 kHz rate loop & companion bridge skeleton.
- `core/osal/pinmux_validator.hpp`: Static/runtime Pin, DMA Stream, and SPI Bus contention validator.
- `companion/vm/launch_companion_vm.sh` & `vm_profile.yaml`: Real QEMU (`aarch64`/`x86_64`) Linux Companion Computer VM launcher supporting `.qcow2`/`.img`/`.iso` images bridged to AeroForge SITL via virtio-serial & UDP.

## v5.0 Additions (ROS 1 + ROS 2 Multi-Distro & Desktop IDE Scaffold)
- `companion/ros_compat/ros_distro_matrix.yaml`: Full ROS 1 (Melodic/Noetic) + ROS 2 (Foxy/Humble/Jazzy/Kilted) compatibility matrix.
- `companion/ros_compat/docker-compose.ros1_ros2_bridge.yml`: Containerized ROS 1 Noetic + ROS 2 Jazzy coexistence via Eclipse Zenoh.
- `desktop-ide/`: Starter scaffold for packaging AeroForge as a native **Code-OSS / Eclipse Theia + Vue 3** desktop IDE with Open VSX plugins, GitHub integration, and AI Flight Agent.
