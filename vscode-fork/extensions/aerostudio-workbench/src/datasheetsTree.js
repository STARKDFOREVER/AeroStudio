const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const toolRegistry = require('./toolRegistry');

class DatasheetsTreeProvider {
  constructor(extensionPath) {
    this.extensionPath = extensionPath;
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChange.event;
  }

  refresh() {
    this._onDidChange.fire();
  }

  getTreeItem(el) {
    return el;
  }

  getChildren() {
    const wsRoot = toolRegistry.getWorkspaceRoot();
    const regPath = [
      wsRoot ? path.join(wsRoot, 'datasheets', 'registry.json') : '',
      path.join(this.extensionPath, 'media', 'datasheets-registry.json')
    ].find(p => p && fs.existsSync(p));
    if (!regPath) return [];
    try {
      const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      return (reg.chips || []).map(c => {
        const ti = new vscode.TreeItem(c.part, vscode.TreeItemCollapsibleState.None);
        ti.description = `${c.vendor} · ${c.revision || c.doc_type}`;
        ti.tooltip = `${c.part} (${c.vendor})\n${c.official_url}`;
        ti.iconPath = new vscode.ThemeIcon('file-pdf');
        ti.command = { command: 'aerostudio.openDatasheetUrl', title: 'Open Official PDF', arguments: [c.official_url] };
        return ti;
      });
    } catch (_) {
      return [];
    }
  }
}

module.exports = { DatasheetsTreeProvider };
