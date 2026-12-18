const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const vscode = require('vscode');
const toolRegistry = require('./toolRegistry');

const REPO_GROUPS = [
  { id: 'ide',    label: '1. IDE 内核 & 原生 Copilot Agent',       icon: 'code' },
  { id: 'eda',    label: '2. ECAD / PCB & 模拟电路仿真',            icon: 'circuit-board' },
  { id: 'mcad',   label: '3. 3D 机械结构 / 机架 CAD (ECAD↔MCAD)',   icon: 'cube' },
  { id: 'hdl',    label: '4. FPGA / HDL 数字硬件 & 逻辑分析',       icon: 'symbol-interface' },
  { id: 'flight', label: '5. 飞控固件 & 通信协议栈',                icon: 'rocket' },
  { id: 'sim',    label: '6. 地面站 / 3D 仿真 / 波形与日志分析',     icon: 'graph-line' },
  { id: 'mcu',    label: '7. 全平台 MCU / 多 RTOS / 通用构建调试',   icon: 'chip' },
  { id: 'ros',    label: '8. ROS 1/2 中间件 & 伴随 Linux VM',       icon: 'vm' }
];

const UPSTREAM_REPOS = [
  // 1. IDE & Agent
  { id: 'vscode', group: 'ide', name: 'VS Code Core (Code - OSS)', role: 'IDE 内核 (TypeScript)', url: 'https://github.com/microsoft/vscode.git', icon: 'code', buildArtifacts: ['out/main.js'], wslBuild: false },
  { id: 'vscode-copilot-chat', group: 'ide', name: 'Copilot Chat (Official OSS)', role: '原生 Agent 扩展源码', url: 'https://github.com/microsoft/vscode-copilot-chat.git', icon: 'sparkle', buildArtifacts: ['dist/extension.js'], wslBuild: false },
  // 2. ECAD & SPICE
  { id: 'kicad', group: 'eda', name: 'KiCad 9 (EDA / PCB)', role: '原理图/PCB/kicad-cli (C++)', url: 'https://github.com/KiCad/kicad-source-mirror.git', icon: 'circuit-board', buildArtifacts: ['build/kicad/kicad', 'build/kicad/kicad.exe', 'build/qa/kicad-cli/kicad-cli'], wslBuild: true },
  { id: 'ngspice', group: 'eda', name: 'ngspice (SPICE 引擎)', role: '开源电路仿真内核 (C)', url: 'https://github.com/imr/ngspice.git', icon: 'pulse', buildArtifacts: ['build/src/ngspice', 'build/src/.libs/libngspice.so'], wslBuild: true },
  // 3. MCAD (3D Mechanical)
  { id: 'FreeCAD', group: 'mcad', name: 'FreeCAD', role: '参数化 3D 机架/外壳 CAD (C++/Python)', url: 'https://github.com/FreeCAD/FreeCAD.git', icon: 'cube', buildArtifacts: ['build/bin/FreeCAD', 'build/bin/FreeCAD.exe'], wslBuild: true },
  { id: 'openscad', group: 'mcad', name: 'OpenSCAD', role: '代码驱动参数化 3D 建模 (C++)', url: 'https://github.com/openscad/openscad.git', icon: 'symbol-ruler', buildArtifacts: ['build/openscad', 'build/openscad.exe'], wslBuild: true },
  // 4. FPGA / HDL & Logic Analyzer
  { id: 'yosys', group: 'hdl', name: 'Yosys', role: '开源 Verilog/SystemVerilog 综合器', url: 'https://github.com/YosysHQ/yosys.git', icon: 'symbol-interface', buildArtifacts: ['yosys'], wslBuild: true },
  { id: 'verilator', group: 'hdl', name: 'Verilator', role: '高速 Verilog/SystemVerilog 仿真器', url: 'https://github.com/verilator/verilator.git', icon: 'run-all', buildArtifacts: ['bin/verilator'], wslBuild: true },
  { id: 'pulseview', group: 'hdl', name: 'sigrok PulseView', role: 'SPI/I2C/UART/CAN/DShot 逻辑分析仪', url: 'https://github.com/sigrokproject/pulseview.git', icon: 'pulse', buildArtifacts: ['build/pulseview'], wslBuild: true },
  // 5. Flight Control & Protocols
  { id: 'PX4-Autopilot', group: 'flight', name: 'PX4-Autopilot', role: 'PX4 飞控 + Gazebo SITL (C++)', url: 'https://github.com/PX4/PX4-Autopilot.git', icon: 'rocket', buildArtifacts: ['build/px4_sitl_default/bin/px4'], wslBuild: true },
  { id: 'ardupilot', group: 'flight', name: 'ArduPilot', role: 'ArduPilot 飞控 + SITL (C++)', url: 'https://github.com/ArduPilot/ardupilot.git', icon: 'compass', buildArtifacts: ['build/sitl/bin/arducopter'], wslBuild: true },
  { id: 'betaflight', group: 'flight', name: 'Betaflight', role: '高动态多旋翼飞控 (C)', url: 'https://github.com/betaflight/betaflight.git', icon: 'flame', buildArtifacts: ['obj/main/betaflight_STM32H743.elf'], wslBuild: true },
  { id: 'mavlink', group: 'flight', name: 'MAVLink Protocol', role: '无人机通信协议与代码生成', url: 'https://github.com/mavlink/mavlink.git', icon: 'radio-tower', buildArtifacts: ['generated/include/mavlink/v2.0/common/mavlink.h'], wslBuild: true },
  { id: 'Micro-XRCE-DDS-Agent', group: 'flight', name: 'Micro-XRCE-DDS-Agent', role: 'PX4 ↔ ROS 2 实时代理 (C++)', url: 'https://github.com/eProsima/Micro-XRCE-DDS-Agent.git', icon: 'broadcast', buildArtifacts: ['build/MicroXRCEAgent'], wslBuild: true },
  // 6. GCS, 3D Sim & Telemetry Scope
  { id: 'qgroundcontrol', group: 'sim', name: 'QGroundControl (GCS)', role: '全功能地面站 (Qt6/QML/C++)', url: 'https://github.com/mavlink/qgroundcontrol.git', icon: 'globe', buildArtifacts: ['build/QGroundControl', 'build/Release/QGroundControl.exe', 'build/QGroundControl.exe'], wslBuild: true },
  { id: 'gz-sim', group: 'sim', name: 'Gazebo Harmonic (gz-sim)', role: '3D 物理与传感器仿真 (C++)', url: 'https://github.com/gazebosim/gz-sim.git', icon: 'layers', buildArtifacts: ['build/bin/gz-sim'], wslBuild: true },
  { id: 'PlotJuggler', group: 'sim', name: 'PlotJuggler', role: '实时示波器/FFT/MAVLink/ROS 波形', url: 'https://github.com/facontidavide/PlotJuggler.git', icon: 'graph-line', buildArtifacts: ['build/bin/plotjuggler', 'build/bin/plotjuggler.exe'], wslBuild: true },
  { id: 'flight_review', group: 'sim', name: 'PX4 Flight Review', role: '.ulg 飞行日志与振动谱分析', url: 'https://github.com/PX4/flight_review.git', icon: 'dashboard', buildArtifacts: ['app/serve.py'], wslBuild: true },
  // 7. Universal MCU SDKs, Multi-RTOS & Cross-Platform Build/Debug
  { id: 'STM32CubeH7', group: 'mcu', name: 'STM32CubeH7 HAL/LL', role: 'ST 官方开源 H7 驱动库', url: 'https://github.com/STMicroelectronics/STM32CubeH7.git', icon: 'chip', buildArtifacts: ['Drivers/STM32H7xx_HAL_Driver'], wslBuild: false },
  { id: 'esp-idf', group: 'mcu', name: 'Espressif ESP-IDF', role: 'ESP32-S3 / RISC-V 完整 SDK', url: 'https://github.com/espressif/esp-idf.git', icon: 'chip', buildArtifacts: ['tools/idf.py'], wslBuild: false },
  { id: 'pico-sdk', group: 'mcu', name: 'Raspberry Pi Pico SDK', role: 'RP2350 / RP2040 双核 SDK', url: 'https://github.com/raspberrypi/pico-sdk.git', icon: 'chip', buildArtifacts: ['pico_sdk_init.cmake'], wslBuild: false },
  { id: 'nuttx', group: 'mcu', name: 'Apache NuttX RTOS', role: 'PX4 底层硬实时操作系统', url: 'https://github.com/apache/nuttx.git', icon: 'server', buildArtifacts: ['nuttx'], wslBuild: true },
  { id: 'zephyr', group: 'mcu', name: 'Zephyr RTOS', role: '跨架构通用 RTOS (DeviceTree)', url: 'https://github.com/zephyrproject-rtos/zephyr.git', icon: 'server-environment', buildArtifacts: ['build/zephyr/zephyr.elf'], wslBuild: true },
  { id: 'FreeRTOS-Kernel', group: 'mcu', name: 'FreeRTOS Kernel', role: '工业通用实时操作系统内核', url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel.git', icon: 'server', buildArtifacts: ['tasks.c'], wslBuild: false },
  { id: 'rt-thread', group: 'mcu', name: 'RT-Thread RTOS', role: '国内全生态开源 RTOS', url: 'https://github.com/RT-Thread/rt-thread.git', icon: 'server', buildArtifacts: ['src/scheduler_up.c'], wslBuild: false },
  { id: 'embassy', group: 'mcu', name: 'Rust Embassy', role: '现代 Rust 异步嵌入式框架', url: 'https://github.com/embassy-rs/embassy.git', icon: 'shield', buildArtifacts: ['Cargo.toml'], wslBuild: true },
  { id: 'platformio-core', group: 'mcu', name: 'PlatformIO Core', role: '跨芯片/跨框架通用构建兼容层', url: 'https://github.com/platformio/platformio-core.git', icon: 'tools', buildArtifacts: ['platformio/__main__.py'], wslBuild: false },
  { id: 'openocd', group: 'mcu', name: 'OpenOCD', role: 'SWD/JTAG 硬件烧录调试 (C)', url: 'https://github.com/openocd-org/openocd.git', icon: 'zap', buildArtifacts: ['src/openocd'], wslBuild: true },
  { id: 'probe-rs', group: 'mcu', name: 'probe-rs', role: '现代 Rust SWD 调试 & RTT 日志', url: 'https://github.com/probe-rs/probe-rs.git', icon: 'debug-alt', buildArtifacts: ['target/release/probe-rs', 'target/release/probe-rs.exe'], wslBuild: true },
  { id: 'cortex-debug', group: 'mcu', name: 'Cortex-Debug Extension', role: 'VS Code ARM 硬件调试扩展源码', url: 'https://github.com/Marus/cortex-debug.git', icon: 'bug', buildArtifacts: ['dist/extension.js'], wslBuild: false },
  // 8. ROS & Companion VM
  { id: 'zenoh', group: 'ros', name: 'Eclipse Zenoh', role: '低延迟分布式通信路由 (Rust)', url: 'https://github.com/eclipse-zenoh/zenoh.git', icon: 'plug', buildArtifacts: ['target/release/zenohd', 'target/release/zenohd.exe'], wslBuild: true },
  { id: 'zenoh-plugin-ros2dds', group: 'ros', name: 'Zenoh ROS 2 DDS Bridge', role: 'ROS 1 / ROS 2 桥接器 (Rust)', url: 'https://github.com/eclipse-zenoh/zenoh-plugin-ros2dds.git', icon: 'git-merge', buildArtifacts: ['target/release/zenoh-bridge-ros2dds'], wslBuild: true },
  { id: 'qemu', group: 'ros', name: 'QEMU', role: '伴随 Linux 虚拟化引擎 (C)', url: 'https://github.com/qemu/qemu.git', icon: 'vm', buildArtifacts: ['build/qemu-system-x86_64', 'build/qemu-system-aarch64'], wslBuild: true }
];

function getRepoStatus(repo) {
  const wsRoot = toolRegistry.getWorkspaceRoot();
  const repoDir = wsRoot ? path.join(wsRoot, 'upstream', repo.id) : '';
  const cloned = Boolean(
    repoDir && fs.existsSync(repoDir) &&
    (fs.existsSync(path.join(repoDir, '.git')) || fs.readdirSync(repoDir).length > 2)
  );
  let builtBinary = '';
  if (cloned) {
    for (const rel of repo.buildArtifacts) {
      const full = path.join(repoDir, rel);
      if (fs.existsSync(full)) {
        builtBinary = full;
        break;
      }
    }
  }
  return { ...repo, repoDir, cloned, built: Boolean(builtBinary), builtBinary };
}

function listAllReposStatus() {
  return UPSTREAM_REPOS.map(getRepoStatus);
}

async function handleRepoAction(repoId) {
  const wsRoot = toolRegistry.getWorkspaceRoot();
  if (!wsRoot) {
    vscode.window.showWarningMessage('请先在 AeroStudio 中打开 AeroStudio 仓库目录（或 AeroStudio.code-workspace）。');
    return;
  }
  const spec = UPSTREAM_REPOS.find(r => r.id === repoId);
  if (!spec) return;
  const st = getRepoStatus(spec);

  if (!st.cloned) {
    const pick = await vscode.window.showInformationMessage(
      `${spec.name} 尚未拉取源码到 upstream/${spec.id}。是否立即克隆官方开源源码？`,
      '克隆源码到 upstream/',
      '取消'
    );
    if (pick === '克隆源码到 upstream/') {
      const targetDir = path.join(wsRoot, 'upstream', spec.id);
      fs.mkdirSync(path.dirname(targetDir), { recursive: true });
      toolRegistry.runSafeTerminal(`Clone ${spec.id}`, `git clone --depth 1 "${spec.url}" "${targetDir}"`);
    }
    return;
  }

  const actions = [];
  if ((st.built && /\.(exe|py)$/.test(st.builtBinary)) || (st.built && !toolRegistry.IS_WIN)) {
    actions.push('运行源码编译出的程序 (Run Built Binary)');
  }
  actions.push(
    '从源码编译 (Build from Source)',
    '在资源管理器中定位源码',
    '导出增量补丁 (git diff -> patches/)'
  );

  const pick = await vscode.window.showQuickPick(actions, {
    placeHolder: `${spec.name}（upstream/${spec.id}）— 选择操作`
  });

  if (pick === '运行源码编译出的程序 (Run Built Binary)') {
    if (st.builtBinary.endsWith('.py')) {
      toolRegistry.runSafeTerminal(`Run ${spec.id}`, `python3 "${st.builtBinary}"`, { wslBash: spec.wslBuild });
    } else if (toolRegistry.IS_WIN && st.builtBinary.endsWith('.exe')) {
      const child = cp.spawn(st.builtBinary, [], { detached: true, stdio: 'ignore' });
      child.unref();
      vscode.window.showInformationMessage(`已启动源码编译产物: ${st.builtBinary}`);
    } else {
      toolRegistry.runSafeTerminal(`Run ${spec.id}`, `"${st.builtBinary}"`, { wslBash: spec.wslBuild });
    }
  } else if (pick === '从源码编译 (Build from Source)') {
    toolRegistry.runSafeTerminal(`Build ${spec.id}`, `bash scripts/build_from_source.sh ${spec.id}`, { wslBash: spec.wslBuild });
  } else if (pick === '在资源管理器中定位源码') {
    vscode.commands.executeCommand('revealInExplorer', vscode.Uri.file(st.repoDir));
  } else if (pick === '导出增量补丁 (git diff -> patches/)') {
    const patchDir = path.join(wsRoot, 'patches', spec.id);
    fs.mkdirSync(patchDir, { recursive: true });
    const outPatch = path.join(patchDir, `aerostudio-${Date.now()}.patch`);
    toolRegistry.runSafeTerminal(`Patch ${spec.id}`, `git -C "${st.repoDir}" diff > "${outPatch}"`);
    vscode.window.showInformationMessage(`已导出增量补丁至 patches/${spec.id}/`);
  }
}

module.exports = {
  REPO_GROUPS,
  UPSTREAM_REPOS,
  getRepoStatus,
  listAllReposStatus,
  handleRepoAction
};
