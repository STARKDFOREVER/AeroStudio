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
            ti.description = '未拉取';
            ti.iconPath = new vscode.ThemeIcon(r.icon, new vscode.ThemeColor('descriptionForeground'));
          }
          ti.tooltip = `${r.name} · ${r.role}\n上游仓库: ${r.url}\n本地源码: ${r.repoDir || '(请先打开 AeroStudio 仓库)'}`;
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
      ['同步硬件引脚 → 固件/DeviceTree/仿真', 'aerostudio.project.json 单一数据源', 'aerostudio.syncHwSwDesign', 'sync'],
      ['跨模块一致性检查（引脚/电压/电源轨）', '结果输出至 VS Code 问题面板', 'aerostudio.checkDesignConsistency', 'checklist'],
      ['ECAD → MCAD 导出 3D STEP 给 FreeCAD', 'kicad-cli pcb export step', 'aerostudio.exportEcadToMcad', 'cube'],
      ['KiCad CLI 运行真实 PCB DRC', '映射违规至 VS Code 问题面板', 'aerostudio.kicadDrc', 'circuit-board'],
      ['编辑协同设计契约 (aerostudio.project.json)', '打开统一项目契约', 'aerostudio.openProjectContract', 'json']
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
  kicadIntegration.init(context);
  collabEngine.init(context);
  copilotIntegration.registerCopilotExtensions(context);

  const sourcesTree = new UpstreamSourcesTreeProvider();
  const skillsTree = new DesignSkillsTreeProvider(context.extensionPath);
  const dsTree = new DatasheetsTreeProvider(context.extensionPath);

  vscode.window.registerTreeDataProvider('aerostudio.upstreamSourcesTree', sourcesTree);
  vscode.window.registerTreeDataProvider('aerostudio.collabTree', new CollabTreeProvider());
  vscode.window.registerTreeDataProvider('aerostudio.designSkillsTree', skillsTree);
  vscode.window.registerTreeDataProvider('aerostudio.datasheetsTree', dsTree);

  context.subscriptions.push(
    vscode.commands.registerCommand('aerostudio.refreshSources', () => {
      sourcesTree.refresh();
      skillsTree.refresh();
      vscode.window.showInformationMessage('AeroStudio: 已刷新全部 33 个开源源码树与工程设计技能库。');
    }),
    vscode.commands.registerCommand('aerostudio.cloneAllSources', async () => {
      const pick = await vscode.window.showQuickPick(
        [
          { label: 'all', description: '全部 33 个成熟开源上游源码' },
          { label: 'ide', description: '1. VS Code Core + Official Copilot Chat' },
          { label: 'eda', description: '2. KiCad 9 + ngspice' },
          { label: 'mcad', description: '3. FreeCAD + OpenSCAD (3D 机械/机架 CAD)' },
          { label: 'hdl', description: '4. Yosys + Verilator + PulseView (FPGA/HDL/逻辑分析)' },
          { label: 'flight', description: '5. PX4 + ArduPilot + Betaflight + MAVLink + Micro-XRCE-DDS' },
          { label: 'sim', description: '6. QGroundControl + Gazebo Harmonic + PlotJuggler + Flight Review' },
          { label: 'mcu', description: '7. STM32CubeH7 + ESP-IDF + Pico-SDK + NuttX/Zephyr/FreeRTOS/RT-Thread/Embassy + PlatformIO + OpenOCD/probe-rs/Cortex-Debug' },
          { label: 'ros', description: '8. Eclipse Zenoh + Zenoh ROS2 Bridge + QEMU' }
        ],
        { placeHolder: '选择要拉取到 upstream/ 的开源模块分组' }
      );
      if (!pick) return;
      if (toolRegistry.IS_WIN) {
        toolRegistry.runSafeTerminal(`Clone ${pick.label}`, `powershell -ExecutionPolicy Bypass -File scripts/bootstrap_upstream_repos.ps1 ${pick.label}`);
      } else {
        toolRegistry.runSafeTerminal(`Clone ${pick.label}`, `bash scripts/bootstrap_upstream_repos.sh ${pick.label}`);
      }
    }),
    vscode.commands.registerCommand('aerostudio.manageSourceRepo', async (repoId) => {
      if (repoId) {
        await sourceRepoManager.handleRepoAction(repoId);
        sourcesTree.refresh();
      }
    }),
    vscode.commands.registerCommand('aerostudio.syncHwSwDesign', () => collabEngine.syncHwSwDesign()),
    vscode.commands.registerCommand('aerostudio.checkDesignConsistency', () => {
      const r = collabEngine.checkDesignConsistency();
      if (r.ok) vscode.window.showInformationMessage(`AeroStudio 跨模块一致性检查完成：发现 ${r.issueCount} 项提示（见「问题」面板）。`);
    }),
    vscode.commands.registerCommand('aerostudio.exportEcadToMcad', () => collabEngine.exportEcadToMcadStep()),
    vscode.commands.registerCommand('aerostudio.openProjectContract', async () => {
      const loaded = collabEngine.loadProjectContract();
      if (!loaded) return vscode.window.showWarningMessage('当前工作区未找到 aerostudio.project.json');
      const doc = await vscode.workspace.openTextDocument(loaded.path);
      await vscode.window.showTextDocument(doc);
    }),
    vscode.commands.registerCommand('aerostudio.openDesignSkill', async (filePath) => {
      if (filePath && fs.existsSync(filePath)) {
        const doc = await vscode.workspace.openTextDocument(filePath);
        await vscode.window.showTextDocument(doc);
      }
    }),
    vscode.commands.registerCommand('aerostudio.kicadDrc', () => kicadIntegration.runRealPcbDrc()),
    vscode.commands.registerCommand('aerostudio.openDatasheetUrl', (url) => {
      if (url) vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand('aerostudio.syncDatasheets', () => {
      const wsRoot = toolRegistry.getWorkspaceRoot();
      const updater = wsRoot ? path.join(wsRoot, 'tools', 'datasheet_updater.py') : '';
      if (updater && fs.existsSync(updater)) {
        toolRegistry.runSafeTerminal('Sync Official Datasheets', 'python3 tools/datasheet_updater.py --sync');
      }
      dsTree.refresh();
      vscode.window.showInformationMessage('AeroStudio: 已触发官方原厂芯片数据手册 ETag/SHA-256 同步检查。');
    })
  );
}

function deactivate() {}
module.exports = { activate, deactivate };
