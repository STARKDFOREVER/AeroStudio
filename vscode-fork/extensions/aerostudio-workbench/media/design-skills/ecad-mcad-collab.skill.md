---
name: ecad-mcad-collab
description: KiCad 9 STEP 与 FreeCAD / OpenSCAD 3D 机架、减震结构及散热外壳协同设计技能
---
# ECAD ↔ MCAD 机电协同设计技能

1. **几何契约同步**：
   - 外框尺寸（`36×36mm`）、安装孔距（`30.5×30.5mm M3`）、USB-C 与 4-in-1 ESC 插座朝向统一定义在 `aerostudio.project.json` 的 `mechanical` 字段。
2. **KiCad → FreeCAD / OpenSCAD 协作流**：
   - 使用 `kicad-cli pcb export step` 导出包含全部元器件 3D 模型的 `hardware/mcad/aerostudio_fc.step`。
   - 在 `upstream/FreeCAD` 中装配至机架模型，检查碳板/减震柱/电池绑带与高器件（电感、电解电容、USB-C）的最小安全间隙 ≥ 1.5mm。
   - 快速参数化打印件（GPS 支架、飞控防震托盘）可使用 `upstream/openscad` 编写 `.scad` 参数化脚本直接生成 STL/STEP。
