const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

class ModulesTreeProvider {
  getTreeItem(el) { return el; }
  getChildren() {
    const items = [
      ['Full Integrated Workbench', 'aerostudio.openWorkbench', 'rocket'],
      ['Pinmux & DMA / SPI Validator', 'aerostudio.openPinmux', 'circuit-board'],
      ['LTspice / Multisim Circuit Lab', 'aerostudio.openCircuitLab', 'pulse'],
      ['KiCad 9 PCB Stackup & BOM/CPL', 'aerostudio.openKiCadPcb', 'layers'],
      ['3D URDF & Gazebo / JSBSim Sim', 'aerostudio.openSim3D', 'globe'],
      ['Companion Linux VM (QEMU/VMware)', 'aerostudio.openVmFleet', 'vm'],
      ['Build C++20 / Rust Firmware', 'aerostudio.buildFirmware', 'tools'],
      ['Flash Target via SWD / OpenOCD', 'aerostudio.flashSwd', 'zap'],
      ['Start Local MCP AI Agent Server', 'aerostudio.startMcpAgent', 'sparkle']
    ];
    return items.map(([label, cmd, icon]) => {
      const ti = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
      ti.command = { command: cmd, title: label };
      ti.iconPath = new vscode.ThemeIcon(icon);
      return ti;
    });
  }
}

class DatasheetsTreeProvider {
  constructor(rootPath) {
    this.rootPath = rootPath;
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
  }
  refresh() { this._onDidChangeTreeData.fire(); }
  getTreeItem(el) { return el; }
  getChildren() {
    const regFile = path.join(this.rootPath, 'datasheets', 'registry.json');
    if (!fs.existsSync(regFile)) return [];
    try {
      const reg = JSON.parse(fs.readFileSync(regFile, 'utf8'));
      return (reg.chips || []).map(c => {
        const ti = new vscode.TreeItem(`${c.part} (${c.vendor})`, vscode.TreeItemCollapsibleState.None);
        ti.description = c.revision || c.doc_type;
        ti.tooltip = `${c.part} — ${c.official_url}`;
        ti.iconPath = new vscode.ThemeIcon('file-pdf');
        ti.command = { command: 'aerostudio.openDatasheetUrl', title: 'Open Official PDF', arguments: [c.official_url] };
        return ti;
      });
    } catch (_) { return []; }
  }
}

function openWorkbenchTab(context, title, initialTab) {
  const panel = vscode.window.createWebviewPanel(
    `aerostudio_${initialTab}`, `AeroStudio: ${title}`, vscode.ViewColumn.One,
    { enableScripts: true, retainContextWhenHidden: true }
  );
  const htmlFile = path.join(context.extensionPath, '..', '..', '..', 'aerostudio.html');
  let html = fs.existsSync(htmlFile)
    ? fs.readFileSync(htmlFile, 'utf8')
    : `<h2>AeroStudio: ${title}</h2><p>Build aerostudio.html at repo root.</p>`;
  if (initialTab && initialTab !== 'workbench') {
    html = html.replace('</body>', `<script>window.addEventListener('load',()=>{const t=document.querySelector('[data-tab="${initialTab}"]');if(t)t.click();});</script></body>`);
  }
  panel.webview.html = html;
}

function activate(context) {
  const repoRoot = path.join(context.extensionPath, '..', '..', '..');
  const dsProvider = new DatasheetsTreeProvider(repoRoot);

  vscode.window.registerTreeDataProvider('aerostudio.modulesTree', new ModulesTreeProvider());
  vscode.window.registerTreeDataProvider('aerostudio.datasheetsTree', dsProvider);

  const sbTarget = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  const cfg = vscode.workspace.getConfiguration('aerostudio');
  sbTarget.text = `$(circuit-board) AeroStudio: ${cfg.get('targetMcu', 'STM32H743VI')} (${cfg.get('rtos', 'Apache NuttX')})`;
  sbTarget.command = 'aerostudio.openWorkbench';
  sbTarget.tooltip = 'Open AeroStudio Flight Controller Workbench (Ctrl+Alt+A)';
  sbTarget.show();
  context.subscriptions.push(sbTarget);

  const runInTerm = (name, cmd) => {
    const term = vscode.window.createTerminal(name);
    term.show();
    term.sendText(cmd);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('aerostudio.openWorkbench',  () => openWorkbenchTab(context, 'Workbench', 'workbench')),
    vscode.commands.registerCommand('aerostudio.openPinmux',     () => openWorkbenchTab(context, 'Pinmux & DMA', 'pinmux')),
    vscode.commands.registerCommand('aerostudio.openCircuitLab', () => openWorkbenchTab(context, 'Circuit Lab', 'circuit')),
    vscode.commands.registerCommand('aerostudio.openKiCadPcb',   () => openWorkbenchTab(context, 'KiCad 9 PCB', 'pcb')),
    vscode.commands.registerCommand('aerostudio.openSim3D',      () => openWorkbenchTab(context, '3D Sim', 'sim')),
    vscode.commands.registerCommand('aerostudio.openVmFleet',    () => openWorkbenchTab(context, 'Companion VM', 'vm')),
    vscode.commands.registerCommand('aerostudio.openDatasheetUrl', (url) => { if (url) vscode.env.openExternal(vscode.Uri.parse(url)); }),
    vscode.commands.registerCommand('aerostudio.syncDatasheets', () => {
      runInTerm('AeroStudio Datasheet Sync', 'python3 tools/datasheet_updater.py --sync');
      dsProvider.refresh();
    }),
    vscode.commands.registerCommand('aerostudio.buildFirmware',  () => runInTerm('AeroStudio Build', 'make test')),
    vscode.commands.registerCommand('aerostudio.flashSwd',       () => runInTerm('AeroStudio SWD Flash', 'bash scripts/flash_swd.sh')),
    vscode.commands.registerCommand('aerostudio.startMcpAgent',  () => runInTerm('AeroStudio MCP Agent', 'python3 agent/mcp_fc_server.py --self-test'))
  );
}

function deactivate() {}
module.exports = { activate, deactivate };
