const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const vscode = require('vscode');

const TOOLCHAIN_SPECS = [
  { id: 'arm-gcc', name: 'ARM GNU Toolchain (arm-none-eabi-gcc)', relBin: path.join('arm-gcc', 'bin'), exe: 'arm-none-eabi-gcc', verArgs: ['--version'] },
  { id: 'cmake', name: 'CMake Build System', relBin: path.join('cmake', 'bin'), exe: 'cmake', verArgs: ['--version'] },
  { id: 'ninja', name: 'Ninja Build Runner', relBin: 'ninja', exe: 'ninja', verArgs: ['--version'] },
  { id: 'openocd', name: 'xPack OpenOCD Debugger', relBin: path.join('openocd', 'bin'), exe: 'openocd', verArgs: ['--version'] }
];

function getBundledToolchainRoot() {
  if (process.env.AEROSTUDIO_TOOLCHAIN_ROOT && fs.existsSync(process.env.AEROSTUDIO_TOOLCHAIN_ROOT)) {
    return process.env.AEROSTUDIO_TOOLCHAIN_ROOT;
  }
  if (process.resourcesPath) {
    const candidate = path.join(process.resourcesPath, 'aerostudio-toolchain');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Ensures integrated terminals inherit bundled offline toolchain PATH automatically.
 */
function activateBundledToolchainEnv(context) {
  const tcRoot = getBundledToolchainRoot();
  if (!tcRoot || !context.environmentVariableCollection) return [];
  const binDirs = TOOLCHAIN_SPECS
    .map(s => path.join(tcRoot, s.relBin))
    .filter(d => fs.existsSync(d));
  if (binDirs.length > 0) {
    const sep = process.platform === 'win32' ? ';' : ':';
    context.environmentVariableCollection.prepend('PATH', binDirs.join(sep) + sep);
  }
  return binDirs;
}

function probeSingleTool(spec, tcRoot) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const bundledExe = tcRoot ? path.join(tcRoot, spec.relBin, spec.exe + ext) : '';
  const useBundled = Boolean(bundledExe && fs.existsSync(bundledExe));
  const target = useBundled ? bundledExe : (spec.exe + ext);

  const res = cp.spawnSync(target, spec.verArgs, { encoding: 'utf8', windowsHide: true, timeout: 4000 });
  const ok = res.status === 0;
  const firstLine = ((res.stdout || res.stderr || '').split(/\r?\n/)[0] || '').trim();
  return {
    id: spec.id,
    name: spec.name,
    source: useBundled ? '内置离线包' : (ok ? '系统 PATH' : '未安装'),
    installed: ok,
    path: useBundled ? bundledExe : (ok ? spec.exe : ''),
    version: ok ? firstLine : ''
  };
}

function inspectAllToolchains() {
  const tcRoot = getBundledToolchainRoot();
  return {
    bundledRoot: tcRoot,
    tools: TOOLCHAIN_SPECS.map(s => probeSingleTool(s, tcRoot))
  };
}

async function showToolchainDiagnostics() {
  const report = inspectAllToolchains();
  const ch = vscode.window.createOutputChannel('AeroStudio Offline Toolchain');
  ch.clear();
  ch.appendLine('=== AeroStudio 离线嵌入式工具链体检报告 ===');
  ch.appendLine(`内置离线目录: ${report.bundledRoot || '(当前为热更新开发版，未包含离线工具链包；通过 CI code-oss-v7.0.0 构建的 .exe 将自动内置)'}`);
  ch.appendLine('');
  for (const t of report.tools) {
    ch.appendLine(`[${t.installed ? 'OK' : 'MISSING'}] ${t.name}`);
    ch.appendLine(`   来源: ${t.source}${t.version ? ` | 版本: ${t.version}` : ''}`);
    if (t.path) ch.appendLine(`   路径: ${t.path}`);
  }
  ch.show(true);
  const okCount = report.tools.filter(t => t.installed).length;
  vscode.window.showInformationMessage(`AeroStudio 工具链检查完成：${okCount}/${report.tools.length} 项就绪（详情见输出面板）。`);
}

module.exports = {
  getBundledToolchainRoot,
  activateBundledToolchainEnv,
  inspectAllToolchains,
  showToolchainDiagnostics
};
