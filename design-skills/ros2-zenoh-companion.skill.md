---
name: ros2-zenoh-companion
description: PX4 uXRCE-DDS、ROS 1/ROS 2、Eclipse Zenoh 跨机通信与 QEMU 伴随主机协同设计技能
---
# ROS 2 / Eclipse Zenoh 与伴随计算机协同设计技能

1. **通信链路**：`PX4 uXRCE-DDS Client` ↔ `upstream/Micro-XRCE-DDS-Agent` ↔ `ROS 2 DDS` ↔ `upstream/zenoh-plugin-ros2dds` ↔ `upstream/zenoh` Router（低延迟无线/以太网传输至地面站或集群节点）。
2. **QoS 与带宽控制**：
   - 高频里程计（`/fmu/out/vehicle_odometry`）与控制指令（`/fmu/in/trajectory_setpoint`）使用 `BEST_EFFORT` + `KEEP_LAST(1)` 避免重传引入延迟抖动。
   - 视觉/点云大流量话题在伴随计算机本地消费，仅通过 Zenoh 转发压缩后的定位与目标状态。
3. **虚拟伴随主机验证**：使用 `upstream/qemu` 启动 Ubuntu ARM64/x86_64 伴随系统镜像，在无真实机载电脑时完成全链路 Offboard 导航与避障测试。
