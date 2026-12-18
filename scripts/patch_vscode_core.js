#!/usr/bin/env node
/**
 * AeroStudio Code-OSS Core Patcher & De-Brander (v7.1.0).
 * Idempotently patches upstream/vscode so AeroStudio becomes an autonomous IDE fork:
 *  1. Electron Main Process (src/main.ts):
 *     Prepends bundled offline embedded toolchains (arm-none-eabi-gcc, cmake, ninja, openocd)
 *     into process.env.PATH before any window, language server, or terminal starts,
 *     and exports AEROSTUDIO_TOOLCHAIN_ROOT / AEROSTUDIO_NATIVE_DOCK_EXE.
 *  2. De-branding Core UI Strings:
 *     Replaces visible "Code - OSS" / "Visual Studio Code" labels in Welcome / Getting Started
 *     and About / Titlebar fallbacks with "AeroStudio" without breaking TypeScript or Copilot.
 *  3. Windows InnoSetup Installer (build/win32/code.iss):
 *     Rebrands installer output & wizard strings from VSCodeSetup -> AeroStudioSetup.
 */
const fs = require('fs');
const path = require('path');

const vscodeDir = process.argv[2] || path.resolve('upstream/vscode');

function patchElectronMain() {
  const mainTsPath = path.join(vscodeDir, 'src', 'main.ts');
  if (!fs.existsSync(mainTsPath)) {
    console.warn('[AeroStudio Core Patch] src/main.ts not found, skipping main patch.');
    return;
  }
  let content = fs.readFileSync(mainTsPath, 'utf8');
  const MARKER = '// [AEROSTUDIO-CORE-PATCH:TOOLCHAIN-ENV]';
  if (content.includes(MARKER)) {
    console.log('[AeroStudio Core Patch] Electron main patch already applied.');
    return;
  }

  const patchSnippet = `
${MARKER}
(function injectAeroStudioBundledToolchains(): void {
\ttry {
\t\tconst resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
\t\tif (!resourcesPath) {
\t\t\treturn;
\t\t}
\t\tconst tcRoot = path.join(resourcesPath, 'aerostudio-toolchain');
\t\tconst nativeDock = path.join(resourcesPath, 'aerostudio-native', 'aerostudio-dock.exe');
\t\tif (fs.existsSync(nativeDock)) {
\t\t\tprocess.env['AEROSTUDIO_NATIVE_DOCK_EXE'] = nativeDock;
\t\t}
\t\tif (fs.existsSync(tcRoot)) {
\t\t\tprocess.env['AEROSTUDIO_TOOLCHAIN_ROOT'] = tcRoot;
\t\t\tconst binDirs = [
\t\t\t\tpath.join(tcRoot, 'arm-gcc', 'bin'),
\t\t\t\tpath.join(tcRoot, 'cmake', 'bin'),
\t\t\t\tpath.join(tcRoot, 'ninja'),
\t\t\t\tpath.join(tcRoot, 'openocd', 'bin')
\t\t\t].filter(d => fs.existsSync(d));
\t\t\tif (binDirs.length > 0) {
\t\t\t\tconst sep = process.platform === 'win32' ? ';' : ':';
\t\t\t\tconst currentPath = process.env['PATH'] || process.env['Path'] || '';
\t\t\t\tconst merged = binDirs.join(sep) + (currentPath ? sep + currentPath : '');
\t\t\t\tprocess.env['PATH'] = merged;
\t\t\t\tif (process.platform === 'win32') {
\t\t\t\t\tprocess.env['Path'] = merged;
\t\t\t\t}
\t\t\t}
\t\t}
\t} catch {
\t\t// Never block Electron startup
\t}
})();
`;

  const importRegex = /^import .+;$/gm;
  let lastMatch = null;
  let m;
  while ((m = importRegex.exec(content)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) {
    console.warn('[AeroStudio Core Patch] Import anchor not found in src/main.ts.');
    return;
  }
  const insertPos = lastMatch.index + lastMatch[0].length;
  content = content.slice(0, insertPos) + '\n' + patchSnippet + content.slice(insertPos);
  fs.writeFileSync(mainTsPath, content, 'utf8');
  console.log('[AeroStudio Core Patch] Patched Electron Main Process:', mainTsPath);
}

function safeReplaceInFile(relPath, replacements) {
  const full = path.join(vscodeDir, relPath);
  if (!fs.existsSync(full)) return false;
  let text = fs.readFileSync(full, 'utf8');
  let changed = false;
  for (const [pattern, replacement] of replacements) {
    const next = text.replace(pattern, replacement);
    if (next !== text) {
      text = next;
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(full, text, 'utf8');
    console.log('[AeroStudio De-Brand] Patched:', relPath);
  }
  return changed;
}

function debrandCoreUiAndInstaller() {
  // 1. De-brand Getting Started / Welcome strings safely
  safeReplaceInFile('src/vs/workbench/contrib/welcomeGettingStarted/common/gettingStartedContent.ts', [
    [/Get Started with VS Code/g, 'Get Started with AeroStudio'],
    [/Learn the Fundamentals of VS Code/g, 'Learn AeroStudio Full-Stack Workflows'],
    [/Visual Studio Code/g, 'AeroStudio'],
    [/VS Code/g, 'AeroStudio']
  ]);

  // 2. De-brand Welcome Page subtitle & fallback product names
  safeReplaceInFile('src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts', [
    [/Editing evolved/g, 'Full-Stack Flight Controller, ECAD/MCAD & Embedded IDE'],
    [/Code - OSS/g, 'AeroStudio']
  ]);

  // 3. De-brand Windows InnoSetup script (keep all existing macros intact!)
  safeReplaceInFile('build/win32/code.iss', [
    [/OutputBaseFilename=VSCodeSetup/g, 'OutputBaseFilename=AeroStudioSetup'],
    [/OutputBaseFilename=VSCodeUserSetup/g, 'OutputBaseFilename=AeroStudioUserSetup']
  ]);

  // 4. De-brand Windows gulpfile user-setup output name if hardcoded
  safeReplaceInFile('build/gulpfile.vscode.win32.ts', [
    [/VSCodeUserSetup-/g, 'AeroStudioUserSetup-'],
    [/VSCodeSetup-/g, 'AeroStudioSetup-']
  ]);
}

patchElectronMain();
debrandCoreUiAndInstaller();
console.log('[AeroStudio Core Patch] Completed all core & de-branding patches.');
