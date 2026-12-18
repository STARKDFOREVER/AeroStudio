# AeroStudio Engineering Copilot Instructions

You are operating inside **AeroStudio IDE** (a Code - OSS fork integrating 32 mature open-source engineering repositories under `upstream/`).

## Core Architectural Principles
1. **Preserve Upstream Open-Source Products Intact**: Never replace mature tools (`vscode`, `vscode-copilot-chat`, `kicad`, `FreeCAD`, `openscad`, `ngspice`, `yosys`, `verilator`, `PX4-Autopilot`, `ardupilot`, `betaflight`, `qgroundcontrol`, `gz-sim`, `PlotJuggler`, `STM32CubeH7`, `esp-idf`, `pico-sdk`, `nuttx`, `zephyr`, `FreeRTOS-Kernel`, `rt-thread`, `embassy`, `openocd`, `probe-rs`, `zenoh`, `qemu`) with toy mocks. Always make incremental, patchable changes (`patches/<repo>/`).
2. **Cross-Module Single Source of Truth**: Treat `aerostudio.project.json` as the shared hardware/firmware/mechanical/simulation contract. When modifying MCU pins, power rails, sensors, or mounting geometry, always update `aerostudio.project.json` and run `aerostudio_sync_hw_sw_design` + `aerostudio_check_design_consistency`.
3. **Invoke Specialized Design Skills**: Before performing non-trivial PCB layout review, SPICE power-rail analysis, RTOS/DMA firmware architecture, ECAD↔MCAD 3D handoff, SITL PID tuning, or ROS 2/Zenoh integration, call `aerostudio_list_design_skills` and `aerostudio_load_design_skill` to follow the verified domain checklist.
4. **Verify Against Official Datasheets & Real CLI Tools**: Call `aerostudio_lookup_datasheet` for chip specs/URLs and `aerostudio_run_kicad_drc` for real PCB DRC rather than guessing.
5. **Cross-Platform Shell Safety**: Never emit Bash `&&` syntax directly into Windows PowerShell 5.1; use PowerShell `; if ($?) { ... }` on Windows or `wsl.exe -e bash -lc "..."` for Linux toolchains.
