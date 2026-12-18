const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

function getWorkspaceRoot() {
  return (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0]?.uri.fsPath) || process.cwd();
}

class StaticCommandTree {
  constructor(items) { this.items = items; }
  getTreeItem(el) { return el; }
  getChildren() {
    return this.items.map(([label, desc, cmd, icon]) => {
      const ti = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
      ti.description = desc;
      ti.command = { command: cmd, title: label };
      ti.iconPath = new vscode.ThemeIcon(icon);
      return ti;
    });
  }
}

class DatasheetsTree {
  constructor() {
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChange.event;
  }
  refresh() { this._onDidChange.fire(); }
  getTreeItem(el) { return el; }
  getChildren() {
    const regPath = path.join(getWorkspaceRoot(), 'datasheets', 'registry.json');
    if (!fs.existsSync(regPath)) return [];
    try {
      const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      return (reg.chips || []).map(c => {
        const ti = new vscode.TreeItem(`${c.part}`, vscode.TreeItemCollapsibleState.None);
        ti.description = `${c.vendor} · ${c.revision || c.doc_type}`;
        ti.tooltip = c.official_url;
        ti.iconPath = new vscode.ThemeIcon('file-pdf');
        ti.command = { command: 'aerostudio.openDatasheetUrl', title: 'Open PDF', arguments: [c.official_url] };
        return ti;
      });
    } catch (_) { return []; }
  }
}

class AiAgentChatViewProvider {
  constructor(context) { this.context = context; }
  resolveWebviewView(webviewView) {
    webviewView.webview.options = { enableScripts: true };
    const cfg = vscode.workspace.getConfiguration('aerostudio.ai');
    webviewView.webview.html = `<!DOCTYPE html><html><body style="font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:8px;margin:0;display:flex;flex-direction:column;height:100vh;box-sizing:border-box;">
      <div style="font-size:11px;opacity:.8;margin-bottom:6px;">Endpoint: <code>${cfg.get('baseUrl')}</code> · Model: <code>${cfg.get('model')}</code></div>
      <div id="log" style="flex:1;overflow-y:auto;font-size:12px;white-space:pre-wrap;border:1px solid var(--vscode-panel-border);padding:6px;margin-bottom:6px;">AeroStudio Native VS Code AI Agent ready.</div>
      <div style="display:flex;gap:4px;">
        <input id="q" type="text" placeholder="Ask AeroStudio AI (OpenAI/DeepSeek/Ollama)..." style="flex:1;background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-input-border);padding:4px 6px;">
        <button id="send" style="background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:none;padding:4px 10px;cursor:pointer;">Send</button>
      </div>
      <script>
        const vscode = acquireVsCodeApi();
        const log = document.getElementById('log');
        const q = document.getElementById('q');
        document.getElementById('send').onclick = () => {
          if (!q.value.trim()) return;
          log.textContent += '\n\n> ' + q.value.trim() + '\n...';
          vscode.postMessage({ type: 'chat', text: q.value.trim() });
          q.value = '';
        };
        window.addEventListener('message', ev => {
          if (ev.data.type === 'reply') log.textContent += '\n' + ev.data.text;
        });
      </script>
    </body></html>`;

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (msg.type !== 'chat') return;
      const c = vscode.workspace.getConfiguration('aerostudio.ai');
      const apiKey = (await this.context.secrets.get('aerostudio.ai.apiKey')) || '';
      try {
        const res = await fetch(c.get('baseUrl'), {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          body: JSON.stringify({ model: c.get('model'), messages: [{ role: 'user', content: msg.text }] })
        });
        const data = await res.json();
        const reply = data?.choices?.[0]?.message?.content || JSON.stringify(data, null, 2);
        webviewView.webview.postMessage({ type: 'reply', text: reply });
      } catch (err) {
        webviewView.webview.postMessage({ type: 'reply', text: 'API Error: ' + err.message });
      }
    });
  }
}

function runTerm(name, cmd) {
  const t = vscode.window.createTerminal(name);
  t.show();
  t.sendText(cmd);
}

function activate(context) {
  const dsTree = new DatasheetsTree();
  vscode.window.registerTreeDataProvider('aerostudio.upstreamTree', new StaticCommandTree([
    ['Clone All Upstream Repos', 'PX4/ArduPilot/KiCad/QGC/Zenoh', 'aerostudio.cloneUpstreamAll', 'cloud-download'],
    ['KiCad 9 PCB Editor', 'hardware/eda/aeroforge_fc_4layer.kicad_pcb', 'aerostudio.launchKiCad', 'circuit-board'],
    ['PX4 SITL + Gazebo Harmonic', 'upstream/PX4-Autopilot', 'aerostudio.runPx4Sitl', 'rocket'],
    ['ArduPilot SITL', 'upstream/ardupilot', 'aerostudio.runArduSitl', 'compass'],
    ['QGroundControl GCS', 'upstream/qgroundcontrol', 'aerostudio.launchQgc', 'radio-tower'],
    ['ROS 1 / ROS 2 Zenoh Bridge', 'upstream/zenoh', 'aerostudio.startZenohBridge', 'plug'],
    ['Companion Linux VM', 'QEMU / VMware Pro', 'aerostudio.launchVm', 'vm']
  ]));
  vscode.window.registerTreeDataProvider('aerostudio.hardwareTree', new StaticCommandTree([
    ['Build & Test C++20 FC Core', 'make test', 'aerostudio.buildFirmware', 'tools'],
    ['Flash Target via SWD / OpenOCD', 'ST-Link V3 @ 4000 kHz', 'aerostudio.flashSwd', 'zap'],
    ['SPICE AC Bode & Transient Lab', 'hardware/eda/spice_analyzer.py', 'aerostudio.runSpice', 'pulse'],
    ['Configure Custom AI Agent API', 'OpenAI / DeepSeek / Ollama', 'aerostudio.configureAiApi', 'key']
  ]));
  vscode.window.registerTreeDataProvider('aerostudio.datasheetsTree', dsTree);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('aerostudio.aiChatView', new AiAgentChatViewProvider(context))
  );

  const sb = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  const cfg = vscode.workspace.getConfiguration('aerostudio');
  sb.text = `$(circuit-board) AeroStudio · ${cfg.get('targetMcu')} (${cfg.get('rtos')})`;
  sb.command = 'aerostudio.buildFirmware';
  sb.show();
  context.subscriptions.push(sb);

  context.subscriptions.push(
    vscode.commands.registerCommand('aerostudio.cloneUpstreamAll', () => runTerm('AeroStudio Upstream', 'bash scripts/bootstrap_upstream_repos.sh all')),
    vscode.commands.registerCommand('aerostudio.launchKiCad',      () => runTerm('AeroStudio KiCad', 'pcbnew hardware/eda/aeroforge_fc_4layer.kicad_pcb || kicad hardware/eda/aeroforge_fc_4layer.kicad_pcb')),
    vscode.commands.registerCommand('aerostudio.runSpice',         () => runTerm('AeroStudio SPICE', 'python3 hardware/eda/spice_analyzer.py')),
    vscode.commands.registerCommand('aerostudio.runPx4Sitl',       () => runTerm('PX4 SITL', 'cd upstream/PX4-Autopilot && make px4_sitl gz_x500')),
    vscode.commands.registerCommand('aerostudio.runArduSitl',      () => runTerm('ArduPilot SITL', 'cd upstream/ardupilot && Tools/autotest/sim_vehicle.py -v ArduCopter --console --map')),
    vscode.commands.registerCommand('aerostudio.launchQgc',        () => runTerm('QGroundControl', 'QGroundControl || ./upstream/qgroundcontrol/build/QGroundControl')),
    vscode.commands.registerCommand('aerostudio.startZenohBridge', () => runTerm('Zenoh ROS Bridge', 'docker compose -f companion/ros_compat/docker-compose.ros1_ros2_bridge.yml up')),
    vscode.commands.registerCommand('aerostudio.launchVm',         () => runTerm('Companion VM', 'bash companion/vm/launch_companion_vm.sh')),
    vscode.commands.registerCommand('aerostudio.buildFirmware',    () => runTerm('AeroStudio Build', 'make test')),
    vscode.commands.registerCommand('aerostudio.flashSwd',         () => runTerm('SWD Flash', 'openocd -f interface/stlink.cfg -f target/stm32h7x.cfg -c "program build/aeroforge_cli verify reset exit"')),
    vscode.commands.registerCommand('aerostudio.openDatasheetUrl', (url) => { if (url) vscode.env.openExternal(vscode.Uri.parse(url)); }),
    vscode.commands.registerCommand('aerostudio.syncDatasheets',   () => { runTerm('Official Datasheets', 'python3 tools/datasheet_updater.py --sync'); dsTree.refresh(); }),
    vscode.commands.registerCommand('aerostudio.configureAiApi',   async () => {
      const url = await vscode.window.showInputBox({ prompt: 'OpenAI-Compatible API Endpoint', value: vscode.workspace.getConfiguration('aerostudio.ai').get('baseUrl') });
      if (!url) return;
      const model = await vscode.window.showInputBox({ prompt: 'Model ID (e.g. deepseek-chat / gpt-4o / qwen2.5-coder)', value: vscode.workspace.getConfiguration('aerostudio.ai').get('model') });
      if (!model) return;
      const key = await vscode.window.showInputBox({ prompt: 'API Key (stored securely in VS Code SecretStorage)', password: true });
      await vscode.workspace.getConfiguration('aerostudio.ai').update('baseUrl', url, vscode.ConfigurationTarget.Global);
      await vscode.workspace.getConfiguration('aerostudio.ai').update('model', model, vscode.ConfigurationTarget.Global);
      if (key !== undefined) await context.secrets.store('aerostudio.ai.apiKey', key);
      vscode.window.showInformationMessage(`AeroStudio AI Agent configured: ${model}`);
    })
  );
}
function deactivate() {}
module.exports = { activate, deactivate };
