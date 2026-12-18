---
name: power-spice-integrity
description: 6S LiPo 电源树、Buck/LDO 纹波抑制、瞬态负载跌落与 ngspice 仿真验证技能
---
# 飞控电源完整性与 ngspice 仿真技能

1. **电源树架构**：`VBAT (6S 18V–26.1V)` → TVS 瞬态抑制（SMBJ28A）→ `TPS54302 (5V/3A)` → 双路独立低噪声 LDO（`3V3_MCU` 与 `3V3_IMU_CLEAN`）。
2. **ngspice 必测仿真项**（使用 `upstream/ngspice`）：
   - **AC 频域分析**：确认 LC 滤波谐振峰 Q < 1.5（阻尼比 ζ ≥ 0.35），500kHz 开关频率处衰减 ≥ 45dB。
   - **瞬态阶跃（`.tran`）**：5V 轨负载 0.2A → 2.0A 阶跃时，下冲不超过 5%（≥ 4.75V），恢复时间 < 200µs。
   - **上电时序**：确认 3.3V 上升单调无回勾，满足 STM32H743 POR/PDR 复位要求。
3. **核对依据**：调用 `aerostudio_lookup_datasheet` 核对目标 MCU 与 IMU 的绝对最大电压与纹波容限。
