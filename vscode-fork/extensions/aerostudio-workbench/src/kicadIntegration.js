const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const vscode = require('vscode');
const toolRegistry = require('./toolRegistry');

let diagCollection = null;

function init(context) {
  diagCollection = vscode.languages.createDiagnosticCollection('aerostudio-kicad');
  context.subscriptions.push(diagCollection);
}

/**
 * Runs real `kicad-cli pcb drc --format json` and maps real violations into VS Code's native Problems panel.
 */
async function runRealPcbDrc(pcbPathInput) {
  const kicadCli = toolRegistry.getTool('kicad-cli');
  if (!kicadCli || !kicadCli.installed) {
    await toolRegistry.promptInstallTool(kicadCli || toolRegistry.getTool('kicad'));
    return { ok: false, error: 'kicad-cli 未安装' };
  }

  const pcbFile = pcbPathInput || toolRegistry.findWorkspaceFileByExt(['.kicad_pcb']);
  if (!pcbFile || !fs.existsSync(pcbFile)) {
    vscode.window.showWarningMessage('当前工作区未找到 .kicad_pcb 文件，请先打开包含 KiCad 工程的文件夹。');
    return { ok: false, error: '未找到 .kicad_pcb 文件' };
  }

  const reportPath = path.join(os.tmpdir(), `aerostudio-drc-${Date.now()}.json`);
  return await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: `KiCad CLI: 正在对 ${path.basename(pcbFile)} 运行真实 DRC...` },
    () => new Promise(resolve => {
      cp.execFile(kicadCli.exePath, ['pcb', 'drc', '--format', 'json', '--output', reportPath, pcbFile], { timeout: 60000 }, (err, stdout, stderr) => {
        if (!fs.existsSync(reportPath)) {
          const msg = (stderr || err?.message || 'kicad-cli DRC 执行失败').trim();
          vscode.window.showErrorMessage(`KiCad DRC 失败: ${msg}`);
          return resolve({ ok: false, error: msg });
        }
        try {
          const data = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
          const violations = [...(data.violations || []), ...(data.unconnected_items || [])];
          const diags = violations.map(v => {
            const sev = v.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
            const d = new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), `[KiCad ${v.type}] ${v.description}`, sev);
            d.source = 'KiCad 9 DRC';
            return d;
          });
          if (diagCollection) {
            diagCollection.clear();
            diagCollection.set(vscode.Uri.file(pcbFile), diags);
          }
          vscode.window.showInformationMessage(`KiCad DRC 完成：发现 ${diags.length} 项违规（已同步至 VS Code「问题」面板）。`);
          resolve({ ok: true, pcbFile, violationCount: diags.length, violations: violations.slice(0, 50) });
        } catch (parseErr) {
          resolve({ ok: false, error: parseErr.message });
        } finally {
          try { fs.unlinkSync(reportPath); } catch (_) {}
        }
      });
    })
  );
}

/**
 * Exports real manufacturing Gerbers via `kicad-cli pcb export gerbers`.
 */
async function exportRealGerbers() {
  const kicadCli = toolRegistry.getTool('kicad-cli');
  if (!kicadCli || !kicadCli.installed) {
    await toolRegistry.promptInstallTool(kicadCli || toolRegistry.getTool('kicad'));
    return;
  }
  const pcbFile = toolRegistry.findWorkspaceFileByExt(['.kicad_pcb']);
  if (!pcbFile) {
    vscode.window.showWarningMessage('当前工作区未找到 .kicad_pcb 文件。');
    return;
  }
  const outDir = path.join(path.dirname(pcbFile), 'gerbers');
  fs.mkdirSync(outDir, { recursive: true });
  toolRegistry.runSafeTerminal(
    'KiCad Export Gerbers',
    `& "${kicadCli.exePath}" pcb export gerbers --output "${outDir}" "${pcbFile}"`
  );
}

module.exports = {
  init,
  runRealPcbDrc,
  exportRealGerbers
};
