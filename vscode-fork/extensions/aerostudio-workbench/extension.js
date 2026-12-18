const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const toolRegistry = require('./src/toolRegistry');
const sourceRepoManager = require('./src/sourceRepoManager');
const kicadIntegration = require('./src/kicadIntegration');
const collabEngine = require('./src/collabEngine');
const { DesignSkillsTreeProvider } = require('./src/designSkillsManager');
const copilotIntegration = require('./src/copilotIntegration');
const { DatasheetsTreeProvider } = require('./src/datasheetsTree');
const { ensureEffectiveRoot } = require('./src/workspaceBootstrap');
const nativeDockManager = require('./src/nativeDockManager');
const toolchainManager = require('./src/toolchainManager');
const updateManager = require('./src/updateManager');
const targetSwitcher = require('./src/targetSwitcher');

class UpstreamSourcesTreeProvider {
  constructor() {
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChange.event;
  }
  refresh() { this._onDidChange.fire(); }
  getTreeItem(el) { return el; }
  getChildren(element) {
    if (!element) {
      const all = sourceRepoManager.listAllReposStatus();
      return sourceRepoManager.REPO_GROUPS.map(g => {
        const members = all.filter(r => r.group === g.id);
        const clonedCount = members.filter(m => m.cloned).length;
        const ti = new vscode.TreeItem(g.label, vscode.TreeItemCollapsibleState.Collapsed);
        ti.description = `${clonedCount}/${members.length}`;
        ti.iconPath = new vscode.ThemeIcon(g.icon);
        ti.groupId = g.id;
        return ti;
      });
    }
    if (element.groupId) {
      return sourceRepoManager.listAllReposStatus()
        .filter(r => r.group === element.groupId)
        .map(r => {
          const ti = new vscode.TreeItem(r.name, vscode.TreeItemCollapsibleState.None);
          if (r.built) {
            ti.description = '✓ 已编译';
            ti.iconPath = new vscode.ThemeIcon(r.icon, new vscode.ThemeColor('testing.iconPassed'));
          } else if (r.cloned) {
            ti.description = '源码已接入';
            ti.iconPath = new vscode.ThemeIcon(r.icon, new vscode.ThemeColor('charts.blue'));
          } else {
            ti.description = '点击拉取源码';
            ti.iconPath = new vscode.ThemeIcon(r.icon, new vscode.ThemeColor('descriptionForeground'));
          }
          ti.tooltip = `${r.name} · ${r.role}\n上游仓库: ${r.url}\n本地源码: ${r.repoDir}`;
          ti.command = { command: 'aerostudio.manageSourceRepo', title: r.name, arguments: [r.id] };
          return ti;
        });
    }
    return [];
  }
}

class CollabTreeProvider {
  getTreeItem(el) { return el; }
  getChildren() {
    const items = [
      ['切换目标芯片 / RTOS / 飞控栈', '自动更新契约、头文件与离线 CMake 工具链', 'aerostudio.switchTarget', 'circuit-board'],
      ['一键交叉编译固件 (CMake + Ninja)', '调用内置离线 ARM GCC 工具链', 'aerostudio.buildFirmware', 'play'],
      ['一键 SWD 烧录调试 (OpenOCD)', '使用目标芯片配置烧录 .elf/.bin', 'aerostudio.flashFirmware', 'zap'],
      ['原生嵌入桌面窗口 (KiCad / FreeCAD / QGC)', 'Win32 HWND 实时跟随窗口缩放', 'aerostudio.dockNativeWindow', 'window'],
      ['释放/还原已嵌入原生窗口', '一键恢复独立桌面窗口', 'aerostudio.undockAllWindows', 'export'],
      ['离线工具链体检 (ARM GCC / CMake / OpenOCD)', '校验内置工具链版本与 PATH', 'aerostudio.checkToolchains', 'tools'],
      ['同步硬件引脚 → 固件/DeviceTree/仿真', '生成 C++/DTS/YAML 并打开', 'aerostudio.syncHwSwDesign', 'sync'],
      ['跨模块一致性检查（引脚/电压/电源轨）', '输出至 AeroStudio 问题面板', 'aerostudio.checkDesignConsistency', 'checklist'],
      ['ECAD → MCAD 导出 3D STEP 给 FreeCAD', 'kicad-cli pcb export step', 'aerostudio.exportEcadToMcad', 'cube'],
      ['KiCad CLI 运行真实 PCB DRC', '违规自动映射至问题面板', 'aerostudio.kicadDrc', 'beaker'],
      ['编辑协同设计契约 (aerostudio.project.json)', '统一硬件/固件/仿真契约', 'aerostudio.openProjectContract', 'json'],
      ['检查 AeroStudio 私有通道更新', '自主发布源 .exe 更新检查', 'aerostudio.checkUpdates', 'cloud-download']
    ];
    return items.map(([label, desc, cmd, icon]) => {
      const ti = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
      ti.description = desc;
      ti.iconPath = new vscode.ThemeIcon(icon);
      ti.command = { command: cmd, title: label };
      return ti;
    });
  }
}

function activate(context) {
  sourceRepoManager.init(context);
  kicadIntegration.init(context);
  collabEngine.init(context);
  copilotIntegration.registerCopilotExtensions(context);
  toolchainManager.activateBundledToolchainEnv(context);
  targetSwitcher.init(context);

  let localVersion = '7.1.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(context.extensionPath, 'package.json'), 'utf8'));
    if (pkg.version) localVersion = pkg.version;
  } catch (_) {}

  const sourcesTree = new UpstreamSourcesTreeProvider();
  const skillsTree = new DesignSkillsTreeProvider(context.extensionPath);
  const dsTree = new DatasheetsTreeProvider(context.extensionPath);

  vscode.window.registerTreeDataProvider('aerostudio.upstreamSourcesTree', sourcesTree);
  vscode.window.registerTreeDataProvider('aerostudio.collabTree', new CollabTreeProvider());
  vscode.window.registerTreeDataProvider('aerostudio.designSkillsTree', skillsTree);
  vscode.window.registerTreeDataProvider('aerostudio.datasheetsTree', dsTree);

  context.subscriptions.push(
    vscode.commands.registerCommand('aerostudio.switchTarget', () => targetSwitcher.switchTargetInteractive()),
    vscode.commands.registerCommand('aerostudio.buildFirmware', () => targetSwitcher.buildFirmwareWithBundledToolchain()),
    vscode.commands.registerCommand('aerostudio.flashFirmware', () => targetSwitcher.flashFirmwareWithOpenOcd()),
    vscode.commands.registerCommand('aerostudio.dockNativeWindow', () =>
      nativeDockManager.dockNativeWindowInteractive(context.extensionPath)
    ),
    vscode.commands.registerCommand('aerostudio.undockAllWindows', () =>
      nativeDockManager.undockAllNativeWindows(context.extensionPath)
    ),
    vscode.commands.registerCommand('aerostudio.checkToolchains', () =>
      toolchainManager.showToolchainDiagnostics()
    ),
    vscode.commands.registerCommand('aerostudio.checkUpdates', () =>
      updateManager.checkPrivateUpdateChannel(localVersion, false)
    ),
    vscode.commands.registerCommand('aerostudio.openDefaultWorkspace', async () => {
      const root = ensureEffectiveRoot(context.extensionPath);
      await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(root), false);
    }),
    vscode.commands.registerCommand('aerostudio.refreshSources', () => {
      sourcesTree.refresh();
      skillsTree.refresh();
      targetSwitcher.refreshStatusBar();
      vscode.window.showInformationMessage('AeroStudio: 已刷新全部 33 个开源源码树、硬件目标与设计技能库。');
    }),
    vscode.commands.registerCommand('aerostudio.cloneAllSources', async () => {
      const root = ensureEffectiveRoot(context.extensionPath);
      const pick = await vscode.window.showQuickPick(
        [
          { label: 'all', description: '全部 33 个成熟开源上游源码' },
          { label: 'ide', description: '1. AeroStudio Core + Copilot Chat' },
          { label: 'eda', description: '2. KiCad 9 + ngspice' },
          { label: 'mcad', description: '3. FreeCAD + OpenSCAD (3D 机械/机架 CAD)' },
          { label: 'hdl', description: '4. Yosys + Verilator + PulseView (FPGA/HDL/逻辑分析)' },
          { label: 'flight', description: '5. PX4 + ArduPilot + Betaflight + MAVLink + Micro-XRCE-DDS' },
          { label: 'sim', description: '6. QGroundControl + Gazebo Harmonic + PlotJuggler + Flight Review' },
          { label: 'mcu', description: '7. STM32CubeH7 + ESP-IDF + Pico-SDK + 多 RTOS + PlatformIO + OpenOCD/probe-rs/Cortex-Debug' },
          { label: 'ros', description: '8. Eclipse Zenoh + Zenoh ROS2 Bridge + QEMU' }
        ],
        { placeHolder: `选择要拉取到 ${path.join(root, 'upstream')} 的开源模块分组` }
      );
      if (!pick) return;
      if (toolRegistry.IS_WIN) {
        toolRegistry.runSafeTerminal(`Clone ${pick.label}`, `powershell -ExecutionPolicy Bypass -File scripts/bootstrap_upstream_repos.ps1 ${pick.label}`, { cwd: root });
      } else {
        toolRegistry.runSafeTerminal(`Clone ${pick.label}`, `bash scripts/bootstrap_upstream_repos.sh ${pick.label}`, { cwd: root });
      }
    }),
    vscode.commands.registerCommand('aerostudio.manageSourceRepo', async (repoId) => {
      if (repoId) {
        await sourceRepoManager.handleRepoAction(repoId);
        sourcesTree.refresh();
      }
    }),
    vscode.commands.registerCommand('aerostudio.syncHwSwDesign', () => collabEngine.syncHwSwDesign()),
    vscode.commands.registerCommand('aerostudio.checkDesignConsistency', async () => {
      const r = collabEngine.checkDesignConsistency();
      if (r.ok) {
        await vscode.commands.executeCommand('workbench.actions.view.problems');
        vscode.window.showInformationMessage(`跨模块一致性检查完成：已核查 ${r.pinCount} 个引脚、${r.railCount} 条电源轨，发现 ${r.issueCount} 项告警（见「问题」面板）。`);
      }
    }),
    vscode.commands.registerCommand('aerostudio.exportEcadToMcad', () => collabEngine.exportEcadToMcadStep()),
    vscode.commands.registerCommand('aerostudio.openProjectContract', async () => {
      const loaded = collabEngine.loadProjectContract();
      if (!loaded) return;
      const doc = await vscode.workspace.openTextDocument(loaded.path);
      await vscode.window.showTextDocument(doc);
    }),
    vscode.commands.registerCommand('aerostudio.invokeDesignSkill', async (skillName, filePath) => {
      try {
        await vscode.commands.executeCommand('workbench.action.chat.open', {
          query: `@aerostudio /skill ${skillName} 请结合当前工作区和 aerostudio.project.json 按该设计技能执行设计审查与辅助`
        });
      } catch (_) {
        if (filePath && fs.existsSync(filePath)) {
          const doc = await vscode.workspace.openTextDocument(filePath);
          await vscode.window.showTextDocument(doc);
        }
      }
    }),
    vscode.commands.registerCommand('aerostudio.openDesignSkill', async (itemOrPath) => {
      const p = typeof itemOrPath === 'string' ? itemOrPath : itemOrPath?.filePath;
      if (p && fs.existsSync(p)) {
        const doc = await vscode.workspace.openTextDocument(p);
        await vscode.window.showTextDocument(doc);
      }
    }),
    vscode.commands.registerCommand('aerostudio.kicadDrc', () => kicadIntegration.runRealPcbDrc()),
    vscode.commands.registerCommand('aerostudio.openDatasheetUrl', (url) => {
      if (url) vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand('aerostudio.syncDatasheets', () => {
      const wsRoot = ensureEffectiveRoot(context.extensionPath);
      const updater = path.join(wsRoot, 'tools', 'datasheet_updater.py');
      if (fs.existsSync(updater)) {
        toolRegistry.runSafeTerminal('Sync Official Datasheets', 'python3 tools/datasheet_updater.py --sync', { cwd: wsRoot });
      }
      dsTree.refresh();
      vscode.window.showInformationMessage('AeroStudio: 已触发官方原厂芯片数据手册 ETag/SHA-256 同步检查。');
    })
  );
}

function deactivate() {
  nativeDockManager.disposeAll();
}

module.exports = { activate, deactivate };
