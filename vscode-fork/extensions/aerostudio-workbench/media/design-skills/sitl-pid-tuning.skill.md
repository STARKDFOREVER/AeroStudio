---
name: sitl-pid-tuning
description: PX4/ArduPilot + Gazebo Harmonic SITL 联调、PlotJuggler/Flight Review FFT 振动与 PID 调参技能
---
# SITL 联合仿真与 PID / 陷波滤波调参技能

1. **闭环仿真链路**：`upstream/PX4-Autopilot`（或 `ardupilot`）→ `upstream/gz-sim` (Gazebo Harmonic) → `upstream/qgroundcontrol` (UDP 14550) → `upstream/PlotJuggler` / `upstream/flight_review`。
2. **系统化调参步骤**：
   - 先用 Flight Review / PlotJuggler 对陀螺仪原始数据做 FFT，识别电机基频与机架共振峰，配置动态陷波滤波器（Dynamic Notch）。
   - 先调角速率环（Rate P/D 抑制超调与高频振荡，再加 I 消除稳态误差），再调姿态角度环（Attitude P），最后调位置与高度环。
   - 每次修改参数后在 Gazebo 中注入阶跃风扰验证相位裕度与恢复时间。
