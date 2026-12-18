const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const vscode = require('vscode');

const dockedSessions = new Map(); // hwnd -> { title, process, watcher }

function findCscExe() {
  const candidates = [
    'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
    'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe'
  ];
  return candidates.find(p => fs.existsSync(p)) || null;
}

/**
 * Resolves aerostudio-dock.exe from Electron resources (bundled in CI)
 * or compiles AeroStudioDock.cs on demand with Windows built-in csc.exe.
 */
function ensureDockHostExe(extensionPath) {
  if (process.platform !== 'win32') return null;

  const envPath = process.env.AEROSTUDIO_NATIVE_DOCK_EXE;
  if (envPath && fs.existsSync(envPath)) return envPath;

  const resPath = process.resourcesPath
    ? path.join(process.resourcesPath, 'aerostudio-native', 'aerostudio-dock.exe')
    : '';
  if (resPath && fs.existsSync(resPath)) return resPath;

  const cachedExe = path.join(os.tmpdir(), 'aerostudio-dock-v71.exe');
  if (fs.existsSync(cachedExe)) return cachedExe;

  const srcCs = path.join(extensionPath, 'media', 'native', 'AeroStudioDock.cs');
  const csc = findCscExe();
  if (csc && fs.existsSync(srcCs)) {
    const res = cp.spawnSync(csc, ['/nologo', '/optimize+', '/target:exe', `/out:${cachedExe}`, srcCs], {
      encoding: 'utf8'
    });
    if (res.status === 0 && fs.existsSync(cachedExe)) {
      return cachedExe;
    }
  }
  return null;
}

function runDockCmd(exe, args) {
  const res = cp.spawnSync(exe, args, { encoding: 'utf8', windowsHide: true });
  const stdout = (res.stdout || '').trim();
  const stderr = (res.stderr || '').trim();
  if (res.status !== 0) {
    return { ok: false, error: stderr || stdout || `exit ${res.status}` };
  }
  try {
    return JSON.parse(stdout);
  } catch (_) {
    return { ok: true, raw: stdout };
  }
}

function listDockableWindows(extensionPath) {
  const exe = ensureDockHostExe(extensionPath);
  if (!exe) return [];
  const data = runDockCmd(exe, ['list']);
  if (!Array.isArray(data)) return [];
  const priorityRe = /(kicad|pcbnew|eeschema|freecad|openscad|qgroundcontrol|gazebo|gz|pulseview|plotjuggler|ngspice)/i;
  return data
    .filter(w => w.title && !/aerostudio/i.test(w.title))
    .sort((a, b) => {
      const pa = priorityRe.test(a.title + ' ' + a.process) ? 0 : 1;
      const pb = priorityRe.test(b.title + ' ' + b.process) ? 0 : 1;
      return pa - pb;
    });
}

async function dockNativeWindowInteractive(extensionPath) {
  if (process.platform !== 'win32') {
    vscode.window.showInformationMessage('Win32 原生 HWND 窗口嵌入当前仅支持 Windows 平台。');
    return;
  }
  const exe = ensureDockHostExe(extensionPath);
  if (!exe) {
    vscode.window.showErrorMessage('未找到 aerostudio-dock.exe 且无法调用 csc.exe 编译。');
    return;
  }

  const wins = listDockableWindows(extensionPath);
  if (wins.length === 0) {
    vscode.window.showWarningMessage('未检测到可嵌入的桌面窗口。请先打开 KiCad 9 / FreeCAD / QGroundControl / Gazebo 后重试。');
    return;
  }

  const pick = await vscode.window.showQuickPick(
    wins.map(w => ({
      label: `$(window) ${w.title}`,
      description: `${w.process} (PID ${w.pid})`,
      detail: `HWND: ${w.hwnd} · Win32 SetParent 原生嵌入并实时跟随 AeroStudio 窗口缩放`,
      win: w
    })),
    { placeHolder: '选择要原生嵌入 AeroStudio 编辑器区域的桌面窗口（KiCad / FreeCAD / QGC / Gazebo 置顶）' }
  );
  if (!pick) return;

  // Spawn dock-watch daemon so embedded window auto-resizes with AeroStudio (left=310, top=65, right=360, bottom=28)
  const watcher = cp.spawn(exe, ['dock-watch', String(pick.win.hwnd), '310', '65', '360', '28'], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  dockedSessions.set(String(pick.win.hwnd), { ...pick.win, watcher });
  watcher.on('exit', () => {
    dockedSessions.delete(String(pick.win.hwnd));
  });

  vscode.window.showInformationMessage(
    `已原生嵌入窗口「${pick.win.title}」并开启实时缩放跟随！点击侧边栏「释放/还原已嵌入原生窗口」可随时恢复为独立窗口。`
  );
}

async function undockAllNativeWindows(extensionPath) {
  if (process.platform !== 'win32') return;
  const exe = ensureDockHostExe(extensionPath);
  if (!exe) return;
  if (dockedSessions.size === 0) {
    vscode.window.showInformationMessage('当前没有已嵌入的原生桌面窗口。');
    return;
  }
  let count = 0;
  for (const [hwnd, sess] of dockedSessions.entries()) {
    try { if (sess.watcher) sess.watcher.kill(); } catch (_) {}
    const res = runDockCmd(exe, ['undock', hwnd]);
    if (res && res.ok) count++;
  }
  dockedSessions.clear();
  vscode.window.showInformationMessage(`已释放并还原 ${count} 个原生窗口到 Windows 桌面。`);
}

function disposeAll() {
  for (const [, sess] of dockedSessions.entries()) {
    try { if (sess.watcher) sess.watcher.kill(); } catch (_) {}
  }
  dockedSessions.clear();
}

module.exports = {
  ensureDockHostExe,
  listDockableWindows,
  dockNativeWindowInteractive,
  undockAllNativeWindows,
  disposeAll
};
