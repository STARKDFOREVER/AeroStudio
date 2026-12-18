const fs = require('fs');
const os = require('os');
const path = require('path');
const vscode = require('vscode');

function copyIfMissing(src, dst) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const fn of fs.readdirSync(src)) {
      copyIfMissing(path.join(src, fn), path.join(dst, fn));
    }
  } else if (!fs.existsSync(dst)) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

/**
 * Returns the active workspace folder if one is open; otherwise automatically uses
 * ~/AeroStudioWorkspace (or aerostudio.defaultWorkspaceDir setting) and seeds missing
 * template files (aerostudio.project.json, scripts/, .vscode/, .github/, design-skills/)
 * so EVERY AeroStudio feature works immediately out-of-the-box without dead-end warnings.
 */
function ensureEffectiveRoot(extensionPath) {
  const openRoot = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0]?.uri.fsPath;
  const cfgDir = vscode.workspace.getConfiguration('aerostudio').get('defaultWorkspaceDir');
  const root = openRoot || cfgDir || path.join(os.homedir(), 'AeroStudioWorkspace');

  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(root, 'upstream'), { recursive: true });
  fs.mkdirSync(path.join(root, 'patches'), { recursive: true });

  if (extensionPath) {
    const tplDir = path.join(extensionPath, 'media', 'template-workspace');
    copyIfMissing(tplDir, root);
    const skillsSrc = path.join(extensionPath, 'media', 'design-skills');
    copyIfMissing(skillsSrc, path.join(root, 'design-skills'));
  }

  return root;
}

module.exports = { ensureEffectiveRoot };
