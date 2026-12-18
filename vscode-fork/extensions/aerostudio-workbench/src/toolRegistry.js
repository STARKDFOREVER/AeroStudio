const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const vscode = require('vscode');

const IS_WIN = process.platform === 'win32';
const LOCALAPPDATA = process.env.LOCALAPPDATA || '';
const PROGRAMFILES = process.env.ProgramFiles || 'C:\\Program Files';
const PROGRAMFILES_X86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

function getWorkspaceRoot() {
  return (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0]?.uri.fsPath) || '';
}

function whichSync(cmd) {
  try {
    const out = cp.execFileSync(IS_WIN ? 'where.exe' : 'which', [cmd], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2500
    });
    const first = out.split(/\r?\n/).map(s => s.trim()).find(Boolean);
    return first && fs.existsSync(first) ? first : null;
  } catch (_) {
    return null;
  }
}

function findFirstExisting(candidates, cliNames = []) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  for (const c of cliNames) {
    const found = whichSync(c);
    if (found) return found;
  }
  return null;
}

function probeVersion(exePath, versionArgs) {
  if (!exePath || !versionArgs) return '';
  try {
    const out = cp.execFileSync(exePath, versionArgs, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 3000
    });
    return out.split(/\r?\n/).map(s => s.trim()).find(Boolean)?.slice(0, 80) || '';
  } catch (_) {
    return '';
  }
}

const TOOL_SPECS = [
  {
    id: 'kicad',
    name: 'KiCad 9 (EDA / PCB)',
    icon: 'circuit-board',
    wingetId: 'KiCad.KiCad',
    downloadUrl: 'https://www.kicad.org/download/windows/',
    winPaths: [
      path.join(PROGRAMFILES, 'KiCad', '9.0', 'bin', 'kicad.exe'),
      path.join(PROGRAMFILES, 'KiCad', '8.0', 'bin', 'kicad.exe'),
      path.join(LOCALAPPDATA, 'Programs', 'KiCad', '9.0', 'bin', 'kicad.exe'),
      path.join(LOCALAPPDATA, 'Programs', 'KiCad', '8.0', 'bin', 'kicad.exe')
    ],
    cli: ['kicad', 'pcbnew']
  },
  {
    id: 'kicad-cli',
    name: 'KiCad CLI (DRC / ERC / Gerber)',
    icon: 'checklist',
    wingetId: 'KiCad.KiCad',
    downloadUrl: 'https://www.kicad.org/download/windows/',
    winPaths: [
      path.join(PROGRAMFILES, 'KiCad', '9.0', 'bin', 'kicad-cli.exe'),
      path.join(PROGRAMFILES, 'KiCad', '8.0', 'bin', 'kicad-cli.exe'),
      path.join(LOCALAPPDATA, 'Programs', 'KiCad', '9.0', 'bin', 'kicad-cli.exe')
    ],
    cli: ['kicad-cli'],
    versionArgs: ['--version']
  },
  {
    id: 'ltspice',
    name: 'LTspice / ngspice',
    icon: 'pulse',
    wingetId: 'AnalogDevices.LTspice',
    downloadUrl: 'https://www.analog.com/en/resources/design-tools-and-calculators/ltspice-simulator.html',
    winPaths: [
      path.join(LOCALAPPDATA, 'Programs', 'ADI', 'LTspice', 'LTspice.exe'),
      path.join(PROGRAMFILES, 'ADI', 'LTspice', 'LTspice.exe'),
      path.join(PROGRAMFILES, 'LTC', 'LTspiceXVII', 'XVIIx64.exe')
    ],
    cli: ['LTspice', 'ngspice']
  },
  {
    id: 'cubemx',
    name: 'STM32CubeMX',
    icon: 'chip',
    wingetId: null,
    downloadUrl: 'https://www.st.com/en/development-tools/stm32cubemx.html',
    winPaths: [
      path.join(PROGRAMFILES, 'STMicroelectronics', 'STM32Cube', 'STM32CubeMX', 'STM32CubeMX.exe')
    ],
    cli: ['STM32CubeMX']
  },
  {
    id: 'qgc',
    name: 'QGroundControl (GCS)',
    icon: 'radio-tower',
    wingetId: 'QGroundControl.QGroundControl',
    downloadUrl: 'https://docs.qgroundcontrol.com/master/en/qgc-user-guide/getting_started/download_and_install.html',
    winPaths: [
      path.join(PROGRAMFILES, 'QGroundControl', 'QGroundControl.exe'),
      path.join(PROGRAMFILES_X86, 'QGroundControl', 'QGroundControl.exe'),
      path.join(LOCALAPPDATA, 'Programs', 'QGroundControl', 'QGroundControl.exe')
    ],
    cli: ['QGroundControl', 'qgroundcontrol']
  },
  {
    id: 'wsl',
    name: 'WSL2 Linux (PX4 / ArduPilot / Gazebo / ROS 2)',
    icon: 'rocket',
    wingetId: null,
    downloadUrl: 'https://learn.microsoft.com/windows/wsl/install',
    winPaths: ['C:\\Windows\\System32\\wsl.exe'],
    cli: ['wsl']
  },
  {
    id: 'vmware',
    name: 'VMware Workstation Pro / QEMU',
    icon: 'vm',
    wingetId: 'SoftwareFreedomConservancy.QEMU',
    downloadUrl: 'https://www.vmware.com/products/desktop-hypervisor/workstation-and-fusion',
    winPaths: [
      path.join(PROGRAMFILES_X86, 'VMware', 'VMware Workstation', 'vmware.exe'),
      path.join(PROGRAMFILES, 'VMware', 'VMware Workstation', 'vmware.exe'),
      path.join(PROGRAMFILES, 'qemu', 'qemu-system-x86_64.exe')
    ],
    cli: ['vmware', 'qemu-system-x86_64']
  },
  {
    id: 'openocd',
    name: 'OpenOCD (SWD Debug & Flash)',
    icon: 'zap',
    wingetId: null,
    downloadUrl: 'https://github.com/xpack-dev-tools/openocd-xpack/releases',
    winPaths: [path.join(PROGRAMFILES, 'OpenOCD', 'bin', 'openocd.exe')],
    cli: ['openocd']
  },
  {
    id: 'arm-gcc',
    name: 'ARM GNU Toolchain (arm-none-eabi-gcc)',
    icon: 'tools',
    wingetId: 'Arm.GnuArmEmbeddedToolchain',
    downloadUrl: 'https://developer.arm.com/downloads/-/arm-gnu-toolchain-downloads',
    winPaths: [],
    cli: ['arm-none-eabi-gcc'],
    versionArgs: ['--version']
  },
  {
    id: 'docker',
    name: 'Docker (ROS 1 / ROS 2 Zenoh Bridge)',
    icon: 'plug',
    wingetId: 'Docker.DockerDesktop',
    downloadUrl: 'https://www.docker.com/products/docker-desktop/',
    winPaths: [path.join(PROGRAMFILES, 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')],
    cli: ['docker'],
    versionArgs: ['--version']
  }
];

function detectAllTools() {
  return TOOL_SPECS.map(spec => {
    const exePath = findFirstExisting(IS_WIN ? spec.winPaths : [], spec.cli);
    return {
      id: spec.id,
      name: spec.name,
      icon: spec.icon,
      installed: Boolean(exePath),
      exePath: exePath || '',
      version: exePath && spec.versionArgs ? probeVersion(exePath, spec.versionArgs) : '',
      wingetId: spec.wingetId,
      downloadUrl: spec.downloadUrl
    };
  });
}

function getTool(id) {
  return detectAllTools().find(t => t.id === id);
}

function findWorkspaceFileByExt(exts) {
  const root = getWorkspaceRoot();
  if (!root || !fs.existsSync(root)) return null;
  let found = null;
  function walk(dir, depth) {
    if (found || depth > 4) return;
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const it of items) {
      if (found) break;
      if (['node_modules', '.git', 'upstream', '.build', 'dist'].includes(it.name)) continue;
      const full = path.join(dir, it.name);
      if (it.isDirectory()) walk(full, depth + 1);
      else if (exts.some(ext => it.name.toLowerCase().endsWith(ext))) found = full;
    }
  }
  walk(root, 0);
  return found;
}

function runSafeTerminal(title, cmd, opts = {}) {
  const { wslBash = false, cwd } = opts;
  const t = vscode.window.createTerminal({ name: title, cwd: cwd || getWorkspaceRoot() || undefined });
  t.show(true);
  if (wslBash && IS_WIN) {
    const escaped = cmd.replace(/"/g, '\\"');
    t.sendText(`wsl.exe -e bash -lc "${escaped}"`);
  } else {
    t.sendText(cmd);
  }
  return t;
}

async function promptInstallTool(tool) {
  const actions = [];
  if (IS_WIN && tool.wingetId) actions.push('使用 winget 安装官方原版');
  if (tool.id === 'wsl' && IS_WIN) actions.push('安装 WSL2 Ubuntu 22.04');
  actions.push('打开官方下载页');

  const pick = await vscode.window.showInformationMessage(
    `本机未检测到 ${tool.name}。AeroStudio 直接集成官方原版软件，是否立即安装？`,
    ...actions
  );
  if (pick === '使用 winget 安装官方原版') {
    runSafeTerminal(`Install ${tool.name}`, `winget install --id ${tool.wingetId} -e --accept-package-agreements --accept-source-agreements`);
  } else if (pick === '安装 WSL2 Ubuntu 22.04') {
    runSafeTerminal('Install WSL2', 'wsl --install -d Ubuntu-22.04');
  } else if (pick === '打开官方下载页' && tool.downloadUrl) {
    vscode.env.openExternal(vscode.Uri.parse(tool.downloadUrl));
  }
}

async function launchTool(id, explicitArgs = null) {
  const tool = getTool(id);
  if (!tool) return false;
  if (!tool.installed) {
    await promptInstallTool(tool);
    return false;
  }

  let args = Array.isArray(explicitArgs) ? explicitArgs : [];
  if (!explicitArgs) {
    if (id === 'kicad') {
      const f = findWorkspaceFileByExt(['.kicad_pro', '.kicad_pcb', '.kicad_sch']);
      if (f) args = [f];
    } else if (id === 'ltspice') {
      const f = findWorkspaceFileByExt(['.asc', '.cir', '.sp']);
      if (f) args = [f];
    } else if (id === 'cubemx') {
      const f = findWorkspaceFileByExt(['.ioc']);
      if (f) args = [f];
    }
  }

  try {
    const child = cp.spawn(tool.exePath, args, { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    vscode.window.showInformationMessage(`已启动原生 ${tool.name}${args.length ? ' (' + path.basename(args[0]) + ')' : ''}`);
    return true;
  } catch (err) {
    vscode.window.showErrorMessage(`启动 ${tool.name} 失败: ${err.message}`);
    return false;
  }
}

module.exports = {
  IS_WIN,
  getWorkspaceRoot,
  detectAllTools,
  getTool,
  findWorkspaceFileByExt,
  runSafeTerminal,
  promptInstallTool,
  launchTool
};
