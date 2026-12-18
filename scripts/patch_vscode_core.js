#!/usr/bin/env node
/**
 * AeroStudio Code-OSS Core Patcher (Electron Main Process).
 * Idempotently patches upstream/vscode/src/main.ts so that AeroStudio:
 *  1. Prepends bundled offline toolchains (arm-none-eabi-gcc, cmake, ninja, openocd)
 *     into process.env.PATH inside the Electron Main Process BEFORE any window,
 *     extension host, language server, or integrated terminal launches.
 *  2. Exports AEROSTUDIO_TOOLCHAIN_ROOT and AEROSTUDIO_NATIVE_DOCK_EXE for
 *     native OS window docking and zero-setup embedded builds.
 */
const fs = require('fs');
const path = require('path');

const vscodeDir = process.argv[2] || path.resolve('upstream/vscode');
const mainTsPath = path.join(vscodeDir, 'src', 'main.ts');

if (!fs.existsSync(mainTsPath)) {
  console.error('[AeroStudio Core Patch] Not found:', mainTsPath);
  process.exit(1);
}

let content = fs.readFileSync(mainTsPath, 'utf8');
const MARKER = '// [AEROSTUDIO-CORE-PATCH:TOOLCHAIN-ENV]';

if (content.includes(MARKER)) {
  console.log('[AeroStudio Core Patch] Already applied to src/main.ts');
  process.exit(0);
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

// Insert right after the last import statement at the top of src/main.ts
const importRegex = /^import .+;$/gm;
let lastMatch = null;
let m;
while ((m = importRegex.exec(content)) !== null) {
  lastMatch = m;
}

if (!lastMatch) {
  console.warn('[AeroStudio Core Patch] Could not find import anchor in src/main.ts; skipping safely.');
  process.exit(0);
}

const insertPos = lastMatch.index + lastMatch[0].length;
content = content.slice(0, insertPos) + '\n' + patchSnippet + content.slice(insertPos);
fs.writeFileSync(mainTsPath, content, 'utf8');
console.log('[AeroStudio Core Patch] Successfully patched Electron Main Process in', mainTsPath);
