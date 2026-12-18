---
name: pcb-4layer-design
description: 4/6层飞控 PCB 叠层设计、高速阻抗控制、双 IMU 抗振与供电隔离、KiCad 9 DRC 审查技能
---
# 飞控 4/6 层 PCB 设计与 KiCad 9 审查规范

1. **推荐 4 层叠层（1.6mm FR4）**：
   - `F.Cu`：高速信号（SPI1/SPI2 24MHz、USB_DP/DM 90Ω 差分）与核心元器件。
   - `In1.Cu`：完整无割裂参考地平面（GND），紧贴 `F.Cu` 保证最小回流环路。
   - `In2.Cu`：5V_BEC / 3V3_MCU / 3V3_IMU_CLEAN 独立铺铜电源层，大电流 VBAT 走线宽度 ≥ 2.5mm（2oz 铜厚优先）。
   - `B.Cu`：低速 I2C/UART/DShot600 输出与去耦电容。
2. **双 IMU（ICM-42688-P + BMI088）布局要点**：
   - 远离 TPS54302 开关电感 ≥ 12mm，远离大电流 ESC 焊盘。
   - 使用独立低噪声 LDO（`3V3_IMU_CLEAN`）供电，VDD/VDDIO 紧贴芯片放置 100nF + 1µF X7R 电容。
   - SPI 信号线串联 22Ω–33Ω 阻尼电阻抑制振铃。
3. **协同与自动化检查**：
   - 变更引脚后必须同步更新 `aerostudio.project.json` 并调用 `aerostudio_sync_hw_sw_design`。
   - 提交前调用 `aerostudio_run_kicad_drc` 确保 0 Errors、0 Unconnected Items，并导出 STEP 供 FreeCAD 做结构干涉检查。
