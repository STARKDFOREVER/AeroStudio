const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const toolRegistry = require('./toolRegistry');

function getSkillsDirs(extensionPath) {
  const ws = toolRegistry.getWorkspaceRoot();
  return [
    ws ? path.join(ws, 'design-skills') : '',
    path.join(extensionPath, 'media', 'design-skills')
  ].filter(d => d && fs.existsSync(d));
}

function parseFrontmatter(content, fallbackName) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  let name = fallbackName;
  let description = '';
  if (m) {
    const nm = m[1].match(/^name:\s*(.+)$/m);
    const dm = m[1].match(/^description:\s*(.+)$/m);
    if (nm) name = nm[1].trim();
    if (dm) description = dm[1].trim();
  }
  return { name, description };
}

function listDesignSkills(extensionPath) {
  const byName = new Map();
  for (const dir of getSkillsDirs(extensionPath)) {
    for (const fn of fs.readdirSync(dir)) {
      if (!fn.endsWith('.skill.md')) continue;
      const full = path.join(dir, fn);
      const raw = fs.readFileSync(full, 'utf8');
      const fallback = fn.replace(/\.skill\.md$/, '');
      const meta = parseFrontmatter(raw, fallback);
      if (!byName.has(meta.name)) {
        byName.set(meta.name, { name: meta.name, description: meta.description, filePath: full });
      }
    }
  }
  return Array.from(byName.values());
}

function loadDesignSkill(extensionPath, skillName) {
  const skills = listDesignSkills(extensionPath);
  const q = String(skillName || '').trim().toLowerCase();
  const hit = skills.find(s => s.name.toLowerCase() === q || s.name.toLowerCase().includes(q));
  if (!hit) return null;
  return { ...hit, content: fs.readFileSync(hit.filePath, 'utf8') };
}

class DesignSkillsTreeProvider {
  constructor(extensionPath) {
    this.extensionPath = extensionPath;
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChange.event;
  }
  refresh() { this._onDidChange.fire(); }
  getTreeItem(el) { return el; }
  getChildren() {
    return listDesignSkills(this.extensionPath).map(s => {
      const ti = new vscode.TreeItem(s.name, vscode.TreeItemCollapsibleState.None);
      ti.description = s.description;
      ti.tooltip = `点击直接在 Copilot Chat 中调用 @aerostudio /skill ${s.name}\n点击右侧编辑图标可查看/修改技能规范\n${s.filePath}`;
      ti.contextValue = 'aerostudioDesignSkill';
      ti.skillName = s.name;
      ti.filePath = s.filePath;
      ti.iconPath = new vscode.ThemeIcon('sparkle');
      // Primary click INVOKES the skill in native Copilot Chat instead of only opening a markdown file!
      ti.command = { command: 'aerostudio.invokeDesignSkill', title: `调用技能 ${s.name}`, arguments: [s.name, s.filePath] };
      return ti;
    });
  }
}

module.exports = {
  listDesignSkills,
  loadDesignSkill,
  DesignSkillsTreeProvider
};
